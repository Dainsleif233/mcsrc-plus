/**
 * Network smoke test: downloads one mapping file per mapping set from its original host, prepares it
 * with the same code path the site uses and parses it with the TeaVM-compiled Java remapper.
 *
 * Skipped by default; run with: MAPPING_SMOKE=1 pnpm exec vitest run src/logic/mappings/MappingSets.smoke.test.ts
 * Requires `cd java && ./gradlew build` first (for java/build/generated/teavm/js/mcsrc.js).
 */
import { describe, expect, it } from "vitest";
import { getAvailableMappings, getMappingSet, resolveMapping, type JarSide, type MappingId, type MappingVersion } from "./MappingSets";

const enabled = !!process.env.MAPPING_SMOKE;

interface Remapper {
    remapEntry(classData: ArrayBufferLike): Int8Array;
    readClassMembers(classBytes: ArrayBuffer): { name: string }[];
    loadMappings(data: ArrayBufferLike, format: string, sourceNamespace: string, targetNamespace: string): void;
    getObfToDeobf(): Map<string, string>;
    clearRemapperState(): void;
}

let remapperPromise: Promise<Remapper> | null = null;
function remapper(): Promise<Remapper> {
    const modulePath = "../../../java/build/generated/teavm/js/mcsrc.js";
    remapperPromise ??= import(/* @vite-ignore */ modulePath) as Promise<Remapper>;
    return remapperPromise;
}

const versions: Record<string, MappingVersion> = {
    "b1.7.3": { id: "b1.7.3", type: "old_beta", releaseTime: "2011-07-07T22:00:00+00:00" },
    "1.8.9": { id: "1.8.9", type: "release", releaseTime: "2015-12-03T09:24:39+00:00" },
    "1.12.2": { id: "1.12.2", type: "release", releaseTime: "2017-09-18T08:39:46+00:00" },
    "1.16.5": { id: "1.16.5", type: "release", releaseTime: "2021-01-14T16:05:32+00:00" },
    "1.20.1": { id: "1.20.1", type: "release", releaseTime: "2023-06-12T13:25:51+00:00" },
};

const cases: { mapping: MappingId; version: string; side?: JarSide; expectedClass: string }[] = [
    { mapping: "yarn", version: "1.16.5", expectedClass: "net/minecraft/client/MinecraftClient" },
    { mapping: "feather", version: "b1.7.3", expectedClass: "net/minecraft/client/Minecraft" },
    { mapping: "feather", version: "b1.7.3", side: "server", expectedClass: "net/minecraft/server/MinecraftServer" },
    { mapping: "feather", version: "1.12.2", expectedClass: "net/minecraft/client/Minecraft" },
    { mapping: "legacy-yarn", version: "1.8.9", expectedClass: "net/minecraft/client/MinecraftClient" },
    { mapping: "srg", version: "1.12.2", expectedClass: "net/minecraft/client/Minecraft" },
    { mapping: "srg", version: "1.16.5", expectedClass: "net/minecraft/client/Minecraft" },
    { mapping: "srg", version: "1.20.1", expectedClass: "net/minecraft/client/main/Main" },
    { mapping: "mcp", version: "1.12.2", expectedClass: "net/minecraft/client/Minecraft" },
    { mapping: "mcp", version: "1.16.5", expectedClass: "net/minecraft/client/Minecraft" },
];

describe.skipIf(!enabled)("mapping sets (network)", () => {
    for (const testCase of cases) {
        it(`${testCase.mapping} ${testCase.version} ${testCase.side ?? "client"}`, { timeout: 180_000 }, async () => {
            const version = versions[testCase.version];
            const set = getMappingSet(testCase.mapping);
            expect(await set.isAvailable(version)).toBe(true);

            const loaded = await set.load(version, { side: testCase.side ?? "client", fetchBlob: fetchBlob });
            expect(loaded).not.toBeNull();
            const text = await loaded!.blob.text();

            if (testCase.mapping === "mcp") {
                // MCP names replaced the SRG member ids
                expect(text).toContain("getMinecraft");
            }

            const java = await remapper();
            java.loadMappings(await loaded!.blob.arrayBuffer(), loaded!.format, loaded!.sourceNamespace, loaded!.targetNamespace);
            const classes = java.getObfToDeobf();
            java.clearRemapperState();

            const targets = new Set(classes.values());
            console.log(`${testCase.mapping} ${testCase.version}: ${loaded!.identity} ${loaded!.format} ${loaded!.sourceNamespace}->${loaded!.targetNamespace}, ${classes.size} classes`);
            expect(classes.size).toBeGreaterThan(100);
            expect(targets.has(testCase.expectedClass)).toBe(true);
        });
    }

    it("remaps a real class (feather 1.12.2 client)", { timeout: 180_000 }, async () => {
        const { readBlob } = await import("@katana-project/zip");
        const version = versions["1.12.2"];
        const loaded = (await getMappingSet("feather").load(version, { side: "client", fetchBlob }))!;
        const manifest = await (await fetch("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json")).json() as { versions: { id: string; url: string }[] };
        const versionJson = await (await fetch(manifest.versions.find(v => v.id === "1.12.2")!.url)).json() as { downloads: { client: { url: string } } };
        const jar = await readBlob(await fetchBlob(versionJson.downloads.client.url), { naive: true });

        const java = await remapper();
        java.loadMappings(await loaded.blob.arrayBuffer(), loaded.format, loaded.sourceNamespace, loaded.targetNamespace);
        const obfName = [...java.getObfToDeobf()].find(([, named]) => named === "net/minecraft/client/Minecraft")![0];
        const entry = jar.entries.find(e => e.name === `${obfName}.class`)!;
        const remapped = java.remapEntry((await entry.bytes()).slice().buffer);
        java.clearRemapperState();

        const bytes = new Uint8Array(remapped.buffer, remapped.byteOffset, remapped.byteLength).slice();
        const members = java.readClassMembers(bytes.buffer).map(member => member.name);
        console.log(`remapped ${obfName} -> Minecraft, sample members: ${members.slice(0, 8).join(", ")}`);
        expect(members).toContain("getInstance");
        expect(new TextDecoder("latin1").decode(bytes)).toContain("net/minecraft/client/Minecraft");
    });

    it("lists and resolves availability", { timeout: 120_000 }, async () => {
        expect(await getAvailableMappings(versions["1.12.2"])).toEqual(["feather", "legacy-yarn", "mcp", "srg", "none"]);
        expect(await getAvailableMappings(versions["1.16.5"])).toEqual(["mojmap", "yarn", "mcp", "srg", "none"]);
        expect(await getAvailableMappings(versions["b1.7.3"])).toEqual(["feather", "none"]);
        expect(await resolveMapping(versions["1.12.2"], null)).toBe("feather");
        expect(await resolveMapping(versions["1.12.2"], "mojmap", "mcp")).toBe("mcp");
        expect(await resolveMapping(versions["1.20.1"], null, "yarn")).toBe("yarn");
    });
});

async function fetchBlob(url: string): Promise<Blob> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
    return response.blob();
}
