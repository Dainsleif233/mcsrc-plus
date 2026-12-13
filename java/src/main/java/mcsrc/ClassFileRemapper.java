package mcsrc;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.Reader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import net.fabricmc.mappingio.MappingVisitor;
import net.fabricmc.mappingio.adapter.MappingDstNsReorder;
import net.fabricmc.mappingio.adapter.MappingSourceNsSwitch;
import net.fabricmc.mappingio.extras.MappingTreeRemapper;
import net.fabricmc.mappingio.format.proguard.ProGuardFileReader;
import net.fabricmc.mappingio.format.srg.SrgFileReader;
import net.fabricmc.mappingio.format.srg.TsrgFileReader;
import net.fabricmc.mappingio.format.tiny.Tiny1FileReader;
import net.fabricmc.mappingio.tree.MappingTree;
import net.fabricmc.mappingio.tree.MemoryMappingTree;
import org.objectweb.asm.ClassReader;
import org.objectweb.asm.ClassWriter;
import org.objectweb.asm.Opcodes;
import org.objectweb.asm.commons.ClassRemapper;
import org.objectweb.asm.commons.Remapper;

/**
 * Remaps obfuscated Minecraft class files using a mapping file.
 *
 * <p>Supported formats (see {@link #FORMAT_PROGUARD} and friends) are read with mapping-io and then
 * normalised into a two-namespace tree: {@code sourceNamespace} (the names present in the jar) to
 * {@code targetNamespace} (the names to show).
 *
 * <p>Namespace names per format:
 * <ul>
 *     <li>{@code proguard}: {@code named} (source of the file) and {@code official}</li>
 *     <li>{@code tiny1}: as declared in the file header (e.g. {@code official intermediary named})</li>
 *     <li>{@code tsrg}: TSRG v1 uses {@code obf} and {@code srg}; TSRG v2 uses its header (e.g. {@code obf srg id})</li>
 *     <li>{@code srg}: {@code obf} and {@code srg}</li>
 * </ul>
 */
public final class ClassFileRemapper {
    public static final String FORMAT_PROGUARD = "proguard";
    public static final String FORMAT_TINY_1 = "tiny1";
    public static final String FORMAT_TSRG = "tsrg";
    public static final String FORMAT_SRG = "srg";

    public static final String NS_OFFICIAL = "official";
    public static final String NS_NAMED = "named";
    public static final String NS_OBF = "obf";
    public static final String NS_SRG = "srg";

    private final MemoryMappingTree mappings;
    private final String sourceNamespace;
    private final String targetNamespace;
    private Remapper remapper;

    /** Mojang ProGuard mappings (named -> obfuscated), remapping obfuscated names to named. */
    public ClassFileRemapper(byte[] mappings) {
        this(mappings, FORMAT_PROGUARD, NS_OFFICIAL, NS_NAMED);
    }

    public ClassFileRemapper(byte[] mappings, IndexData index) {
        this(mappings, FORMAT_PROGUARD, NS_OFFICIAL, NS_NAMED);
        setIndex(index);
    }

    public ClassFileRemapper(byte[] mappings, String format, String sourceNamespace, String targetNamespace) {
        this.sourceNamespace = Objects.requireNonNull(sourceNamespace, "sourceNamespace");
        this.targetNamespace = Objects.requireNonNull(targetNamespace, "targetNamespace");
        this.mappings = readMappings(mappings, format, sourceNamespace, targetNamespace);
        setIndex(IndexData.empty());
    }

    public void setIndex(IndexData index) {
        remapper = new InheritanceAwareRemapper(
                mappings, sourceNamespace, targetNamespace, Objects.requireNonNull(index, "index"));
    }

    public Map<String, String> classMappings() {
        int obfuscatedNamespace = mappings.getNamespaceId(sourceNamespace);
        int deobfuscatedNamespace = mappings.getNamespaceId(targetNamespace);
        Map<String, String> result = new HashMap<>();

        for (MappingTree.ClassMapping mapping : mappings.getClasses()) {
            String from = mapping.getName(obfuscatedNamespace);
            String to = mapping.getName(deobfuscatedNamespace);

            if (from != null && to != null) {
                result.put(from, to);
            }
        }

        return Map.copyOf(result);
    }

    public byte[] remap(byte[] classBytes) {
        ClassReader reader = new ClassReader(classBytes);
        ClassWriter writer = new ClassWriter(0) {
            @Override
            protected String getCommonSuperClass(String type1, String type2) {
                return "java/lang/Object";
            }
        };

        reader.accept(
                new ClassRemapper(new LocalRenameVisitor(Opcodes.ASM9, writer), remapper),
                ClassReader.SKIP_FRAMES);
        return writer.toByteArray();
    }

    static MemoryMappingTree readMappings(byte[] mappings, String format, String sourceNamespace, String targetNamespace) {
        var raw = new MemoryMappingTree();

        try (Reader reader = new BufferedReader(
                new InputStreamReader(new ByteArrayInputStream(mappings), StandardCharsets.UTF_8))) {
            switch (format) {
                case FORMAT_PROGUARD -> ProGuardFileReader.read(reader, NS_NAMED, NS_OFFICIAL, raw);
                case FORMAT_TINY_1 -> Tiny1FileReader.read(reader, raw);
                case FORMAT_TSRG -> TsrgFileReader.read(reader, NS_OBF, NS_SRG, raw);
                case FORMAT_SRG -> SrgFileReader.read(reader, NS_OBF, NS_SRG, raw);
                default -> throw new IllegalArgumentException("Unsupported mapping format: " + format);
            }
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }

        if (!sourceNamespace.equals(raw.getSrcNamespace()) && raw.getNamespaceId(sourceNamespace) == MappingTree.NULL_NAMESPACE_ID) {
            throw new IllegalArgumentException("Unknown source namespace " + sourceNamespace + " in " + format + " mappings");
        }

        if (raw.getNamespaceId(targetNamespace) == MappingTree.NULL_NAMESPACE_ID) {
            throw new IllegalArgumentException("Unknown target namespace " + targetNamespace + " in " + format + " mappings");
        }

        // Normalise into sourceNamespace -> targetNamespace so lookups use the (hashed) source names
        var tree = new MemoryMappingTree();

        try {
            MappingVisitor visitor = new MappingDstNsReorder(tree, targetNamespace);

            if (!sourceNamespace.equals(raw.getSrcNamespace())) {
                // Drop entries that do not exist in the source namespace (e.g. server-only classes for a client jar)
                visitor = new MappingSourceNsSwitch(visitor, sourceNamespace, true);
            }

            raw.accept(visitor);
        } catch (IOException exception) {
            throw new UncheckedIOException(exception);
        }

        fillMissingNames(tree);
        tree.setIndexByDstNames(true);
        return tree;
    }

    /** Elements without a target name keep their source name instead of being remapped to null. */
    private static void fillMissingNames(MemoryMappingTree tree) {
        for (MappingTree.ClassMapping cls : tree.getClasses()) {
            if (cls.getDstName(0) == null) {
                cls.setDstName(cls.getSrcName(), 0);
            }

            for (MappingTree.FieldMapping field : cls.getFields()) {
                if (field.getDstName(0) == null) {
                    field.setDstName(field.getSrcName(), 0);
                }
            }

            for (MappingTree.MethodMapping method : cls.getMethods()) {
                if (method.getDstName(0) == null) {
                    method.setDstName(method.getSrcName(), 0);
                }
            }
        }
    }

    private static final class InheritanceAwareRemapper extends Remapper {
        private final MemoryMappingTree mappings;
        private final MappingTreeRemapper delegate;
        private final IndexData index;
        private final int fromNamespace;
        private final int toNamespace;

        private InheritanceAwareRemapper(
                MemoryMappingTree mappings, String sourceNamespace, String targetNamespace, IndexData index) {
            super(Opcodes.ASM9);
            this.mappings = mappings;
            this.delegate = new MappingTreeRemapper(mappings, sourceNamespace, targetNamespace);
            this.index = index;
            this.fromNamespace = mappings.getNamespaceId(sourceNamespace);
            this.toNamespace = mappings.getNamespaceId(targetNamespace);
        }

        @Override
        public String map(String internalName) {
            return delegate.map(internalName);
        }

        @Override
        public String mapMethodName(String owner, String name, String descriptor) {
            if (name.equals("<init>") || name.equals("<clinit>")) {
                return name;
            }

            MappingTree.MethodMapping mapping = mappings.getMethod(owner, name, descriptor, fromNamespace);

            if (mapping != null) {
                return mapping.getName(toNamespace);
            }

            if (!index.classes().containsKey(owner) || hasMember(owner, name, descriptor, true)) {
                return name;
            }

            String inheritedOwner = findInheritedMemberOwner(owner, name, descriptor, true);
            return inheritedOwner == null ? name : delegate.mapMethodName(inheritedOwner, name, descriptor);
        }

        @Override
        public String mapFieldName(String owner, String name, String descriptor) {
            MappingTree.FieldMapping mapping = mappings.getField(owner, name, descriptor, fromNamespace);

            if (mapping != null) {
                return mapping.getName(toNamespace);
            }

            if (!index.classes().containsKey(owner) || hasMember(owner, name, descriptor, false)) {
                return name;
            }

            String inheritedOwner = findInheritedMemberOwner(owner, name, descriptor, false);
            return inheritedOwner == null ? name : delegate.mapFieldName(inheritedOwner, name, descriptor);
        }

        @Override
        public String mapRecordComponentName(String owner, String name, String descriptor) {
            return delegate.mapRecordComponentName(owner, name, descriptor);
        }

        private String findInheritedMemberOwner(String owner, String name, String descriptor, boolean method) {
            ArrayDeque<String> queue = new ArrayDeque<>();
            Set<String> visited = new HashSet<>();
            addParents(owner, queue);

            while (!queue.isEmpty()) {
                String parent = queue.removeFirst();

                if (!visited.add(parent)) {
                    continue;
                }

                if (hasMember(parent, name, descriptor, method)) {
                    return parent;
                }

                addParents(parent, queue);
            }

            return null;
        }

        private boolean hasMember(String owner, String name, String descriptor, boolean method) {
            MemberData memberData = index.members().get(owner);

            if (memberData == null) {
                return false;
            }

            return method
                    ? memberData.methods().contains(new Entry.Method(owner, name, descriptor))
                    : memberData.fields().contains(new Entry.Field(owner, name, descriptor));
        }

        private void addParents(String owner, ArrayDeque<String> queue) {
            ClassData classData = index.classes().get(owner);

            if (classData == null) {
                return;
            }

            if (classData.superName() != null) {
                queue.add(classData.superName());
            }

            queue.addAll(classData.interfaces());
        }
    }
}
