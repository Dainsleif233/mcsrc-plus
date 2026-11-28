package mcsrc;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import net.fabricmc.mappingio.tree.MemoryMappingTree;
import org.junit.jupiter.api.Test;

class ClassFileRemapperTest {
    private static byte[] bytes(String text) {
        return text.getBytes(StandardCharsets.UTF_8);
    }

    @Test
    void proguardMapsOfficialToNamed() {
        String proguard = """
                net.minecraft.client.Minecraft -> bib:
                    int fpsCounter -> c
                    void run() -> a
                """;

        var remapper = new ClassFileRemapper(bytes(proguard));
        assertEquals(Map.of("bib", "net/minecraft/client/Minecraft"), remapper.classMappings());

        MemoryMappingTree tree = ClassFileRemapper.readMappings(bytes(proguard), "proguard", "official", "named");
        assertEquals("run", tree.getMethod("bib", "a", "()V").getDstName(0));
        assertEquals("fpsCounter", tree.getField("bib", "c", "I").getDstName(0));
    }

    @Test
    void tinyV1WithIntermediarySourceIsSwitchedToOfficial() {
        String tiny = """
                v1\tofficial\tintermediary\tnamed
                CLASS\tbib\tnet/minecraft/class_310\tnet/minecraft/client/Minecraft
                CLASS\tbsa\tnet/minecraft/class_636\tnet/minecraft/client/network/ClientPlayerInteractionManager
                FIELD\tbib\tLbsa;\tc\tfield_1761\tinteractionManager
                METHOD\tbib\t(Lbsa;)V\ta\tmethod_1\tsetInteractionManager
                """;

        var remapper = new ClassFileRemapper(bytes(tiny), "tiny1", "official", "named");
        assertEquals("net/minecraft/client/Minecraft", remapper.classMappings().get("bib"));

        MemoryMappingTree tree = ClassFileRemapper.readMappings(bytes(tiny), "tiny1", "official", "named");
        assertEquals("interactionManager", tree.getField("bib", "c", "Lbsa;").getDstName(0));
        assertEquals("setInteractionManager", tree.getMethod("bib", "a", "(Lbsa;)V").getDstName(0));
    }

    @Test
    void featherClientOfficialDropsServerOnlyClasses() {
        String tiny = """
                v1\tintermediary\tclientOfficial\tserverOfficial\tnamed
                CLASS\tnet/minecraft/unmapped/C_1\tuq\t\tnet/minecraft/client/render/WorldRenderer
                CLASS\tnet/minecraft/unmapped/C_2\t\tabc\tnet/minecraft/server/ServerThing
                CLASS\tnet/minecraft/unmapped/C_3\tab\tcd\tnet/minecraft/world/World
                FIELD\tnet/minecraft/unmapped/C_3\tI\tf_1\tx\ty\theight
                """;

        var client = new ClassFileRemapper(bytes(tiny), "tiny1", "clientOfficial", "named").classMappings();
        assertEquals("net/minecraft/client/render/WorldRenderer", client.get("uq"));
        assertEquals("net/minecraft/world/World", client.get("ab"));
        assertFalse(client.containsKey("abc"));
        assertEquals(2, client.size());

        var server = new ClassFileRemapper(bytes(tiny), "tiny1", "serverOfficial", "named").classMappings();
        assertEquals("net/minecraft/server/ServerThing", server.get("abc"));
        assertEquals("net/minecraft/world/World", server.get("cd"));

        MemoryMappingTree tree = ClassFileRemapper.readMappings(bytes(tiny), "tiny1", "serverOfficial", "named");
        assertEquals("height", tree.getField("cd", "y", "I").getDstName(0));
    }

    @Test
    void tsrgV1() {
        String tsrg = """
                a net/minecraft/util/text/TextFormatting
                \ta BLACK
                \ta (I)La; func_175744_a
                """;

        MemoryMappingTree tree = ClassFileRemapper.readMappings(bytes(tsrg), "tsrg", "obf", "srg");
        assertEquals("net/minecraft/util/text/TextFormatting", tree.getClass("a").getDstName(0));
        assertEquals("func_175744_a", tree.getMethod("a", "a", "(I)La;").getDstName(0));
        assertEquals("BLACK", tree.getField("a", "a", null).getDstName(0));
    }

    @Test
    void tsrgV2() {
        String tsrg = """
                tsrg2 obf srg id
                a net/minecraft/src/C_1_ 1
                \ta f_2_ 2
                \ta (I)La; m_3_ 3
                \t\t0 o p_4_ 4
                """;

        var remapper = new ClassFileRemapper(bytes(tsrg), "tsrg", "obf", "srg");
        assertEquals(Map.of("a", "net/minecraft/src/C_1_"), remapper.classMappings());

        MemoryMappingTree tree = ClassFileRemapper.readMappings(bytes(tsrg), "tsrg", "obf", "srg");
        assertEquals("m_3_", tree.getMethod("a", "a", "(I)La;").getDstName(0));
    }

    @Test
    void classicSrg() {
        String srg = """
                PK: . net/minecraft/src
                CL: a net/minecraft/util/text/TextFormatting
                FD: a/a net/minecraft/util/text/TextFormatting/field_1_a
                MD: a/a (I)La; net/minecraft/util/text/TextFormatting/func_175744_a (I)Lnet/minecraft/util/text/TextFormatting;
                """;

        MemoryMappingTree tree = ClassFileRemapper.readMappings(bytes(srg), "srg", "obf", "srg");
        assertEquals("net/minecraft/util/text/TextFormatting", tree.getClass("a").getDstName(0));
        assertEquals("func_175744_a", tree.getMethod("a", "a", "(I)La;").getDstName(0));
    }

    @Test
    void unknownNamespaceFails() {
        assertThrows(IllegalArgumentException.class,
                () -> new ClassFileRemapper(bytes("v1\tofficial\tnamed\n"), "tiny1", "clientOfficial", "named"));
        assertThrows(IllegalArgumentException.class,
                () -> new ClassFileRemapper(bytes("v1\tofficial\tnamed\n"), "nope", "official", "named"));
    }
}
