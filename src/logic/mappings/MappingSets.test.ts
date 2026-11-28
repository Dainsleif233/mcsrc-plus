import { describe, expect, it } from "vitest";
import {
    applyMcpNames, applyMojangClassNames, parseProguardClassNames, filterMcpConfigVersions, hasMojangMappings, latestBuildsByGameVersion, minorLine, parseCsv,
    parseMcpCsv, parseMcpSnapshotVersion, parseMcpStableVersion, parseMavenMetadataVersions, parseVersionWithMapping,
    pickMcpNames, resolveMapping, toOrnitheVersionId, getAvailableMappings, type McpNamesSource,
} from "./MappingSets";

const version = (id: string, releaseTime: string, type = "release") => ({ id, releaseTime, type });

describe("MappingSets", () => {
    it("detects Mojang mappings", () => {
        expect(hasMojangMappings(version("1.14.4", "2019-07-19T09:25:47+00:00"))).toBe(true);
        expect(hasMojangMappings(version("1.14.3", "2019-06-24T12:52:52+00:00"))).toBe(false);
        expect(hasMojangMappings(version("1.21.11", "2025-12-09T12:00:00+00:00"))).toBe(true);
        expect(hasMojangMappings(version("26.1", "2026-03-24T00:00:00+00:00"))).toBe(false);
        expect(hasMojangMappings(version("1.14_combat-3", "2019-10-31T00:00:00+00:00", "pending"))).toBe(false);
    });

    it("normalizes Mojang ids to Ornithe ids", () => {
        expect(toOrnitheVersionId("1.14 Pre-Release 3")).toBe("1.14-pre3");
        expect(toOrnitheVersionId("1.0")).toBe("1.0.0");
        expect(toOrnitheVersionId("b1.7.3")).toBe("b1.7.3");
        expect(toOrnitheVersionId("1.12.2")).toBe("1.12.2");
        expect(toOrnitheVersionId("b1.3b")).toBe("b1.3");
        expect(toOrnitheVersionId("a1.2.2a")).toBe("a1.2.2-1624");
        expect(toOrnitheVersionId("a1.2.2b")).toBe("a1.2.2");
        expect(toOrnitheVersionId("a1.2.1")).toBe("a1.2.1_01");
        expect(toOrnitheVersionId("c0.30_01c")).toBe("c0.30-c-renew");
    });

    it("keeps the highest build per game version", () => {
        const builds = latestBuildsByGameVersion([
            { gameVersion: "1.16.5", version: "1.16.5+build.4", build: 4 },
            { gameVersion: "1.16.5", version: "1.16.5+build.10", build: 10 },
            { gameVersion: "1.16.4", version: "1.16.4+build.9", build: 9 },
        ]);
        expect(builds.get("1.16.5")).toBe("1.16.5+build.10");
        expect(builds.get("1.16.4")).toBe("1.16.4+build.9");
    });

    it("filters MCPConfig versions", () => {
        const versions = parseMavenMetadataVersions(`<metadata><versioning><versions>
            <version>1.21-20240613.102039</version><version>1.21</version><version>1.13-2018.09.12.04.11.00</version>
            <version>1.13</version><version>26.1</version><version>1.20.2-rc1</version><version>23w13a_or_b</version>
        </versions></versioning></metadata>`);
        expect(filterMcpConfigVersions(versions)).toEqual(["1.21", "1.13", "1.20.2-rc1", "23w13a_or_b"]);
    });

    it("picks MCP names per Minecraft version", () => {
        const stable = ["39-1.12", "32-1.11", "31-1.11", "60-1.15", "58-1.14.4", "22-1.8.9", "12-1.7.10"]
            .map(v => parseMcpStableVersion(v)!) as McpNamesSource[];
        const snapshots = ["20210309-1.16", "20201028-1.16.3", "20200916-031830-1.16.2", "20171003-1.12", "20140624-1.7.10-pre4", "20131111-1.6.3"]
            .map(v => parseMcpSnapshotVersion(v)!) as McpNamesSource[];

        expect(parseMcpSnapshotVersion("20200916-031830-1.16.2")?.mcVersion).toBe("1.16.2");
        expect(pickMcpNames("1.12.2", stable, snapshots)?.version).toBe("39-1.12");
        expect(pickMcpNames("1.12", stable, snapshots)?.version).toBe("39-1.12");
        expect(pickMcpNames("1.11.2", stable, snapshots)?.version).toBe("32-1.11");
        expect(pickMcpNames("1.16.5", stable, snapshots)?.version).toBe("20201028-1.16.3");
        expect(pickMcpNames("1.16", stable, snapshots)?.version).toBe("20210309-1.16");
        expect(pickMcpNames("1.7.10-pre4", stable, snapshots)?.version).toBe("20140624-1.7.10-pre4");
        expect(pickMcpNames("1.6.4", stable, snapshots)?.version).toBe("20131111-1.6.3");
        expect(pickMcpNames("1.17.1", stable, snapshots)).toBeNull();
        expect(minorLine("1.7.10-pre4")).toBe("1.7");
        expect(minorLine("18w49a")).toBeNull();
    });

    it("parses MCP csv and renames SRG members", () => {
        expect(parseCsv('a,"b,c","d ""e"""\n1,2,3')).toEqual([["a", "b,c", 'd "e"'], ["1", "2", "3"]]);
        const methods = parseMcpCsv('searge,name,side,desc\nfunc_71410_x,getMinecraft,0,"Return, the singleton"\nfunc_1_a,,0,\n');
        expect(methods.get("func_71410_x")).toBe("getMinecraft");
        expect(methods.has("func_1_a")).toBe(false);

        const names = new Map([["func_71410_x", "getMinecraft"], ["field_71432_P", "theMinecraft"], ["field_226097_a_", "m00"]]);
        expect(applyMcpNames("MD: bib/z ()Lbib; net/minecraft/client/Minecraft/func_71410_x ()Lnet/minecraft/client/Minecraft;", names))
            .toBe("MD: bib/z ()Lbib; net/minecraft/client/Minecraft/getMinecraft ()Lnet/minecraft/client/Minecraft;");
        expect(applyMcpNames("\ta field_226097_a_\n\tb field_226098_b_\n\tz ()V func_71410_x", names))
            .toBe("\ta m00\n\tb field_226098_b_\n\tz ()V getMinecraft");
    });

    it("gives 1.17+ SRG classes their Mojang names", () => {
        const classes = parseProguardClassNames([
            "# comment",
            "net.minecraft.server.commands.TeleportCommand -> aac:",
            "    int field -> a",
            "net.minecraft.server.commands.TeleportCommand$LookAt -> aac$a:",
        ].join("\n"));
        expect(classes.get("aac$a")).toBe("net/minecraft/server/commands/TeleportCommand$LookAt");
        expect(applyMojangClassNames([
            "tsrg2 obf srg id",
            "aac net/minecraft/src/C_5384_ 5384",
            "\ta f_1_ 1",
            "aac$a net/minecraft/src/C_5384_$C_5385_ 5385",
            "zzz net/minecraft/src/C_9_ 9",
        ].join("\n"), classes)).toBe([
            "tsrg2 obf srg id",
            "aac net/minecraft/server/commands/TeleportCommand 5384",
            "\ta f_1_ 1",
            "aac$a net/minecraft/server/commands/TeleportCommand$LookAt 5385",
            "zzz net/minecraft/src/C_9_ 9",
        ].join("\n"));
    });

    it("parses version mapping suffixes", () => {
        expect(parseVersionWithMapping("1.12.2@mcp")).toEqual({ version: "1.12.2", mapping: "mcp" });
        expect(parseVersionWithMapping("1.12.2")).toEqual({ version: "1.12.2" });
        expect(parseVersionWithMapping("1.12.2@foo")).toEqual({ version: "1.12.2@foo" });
    });

    it("only offers no mappings for unobfuscated versions", async () => {
        const unobfuscated = version("26.1", "2026-03-24T00:00:00+00:00");
        expect(await getAvailableMappings(unobfuscated)).toEqual(["none"]);
        expect(await resolveMapping(unobfuscated, "yarn", "mcp")).toBe("none");
        expect(await getAvailableMappings(version("25w46a_unobfuscated", "2025-11-11T00:00:00+00:00", "unobfuscated"))).toEqual(["none"]);
        // Mojang mappings resolve without touching the network
        expect(await resolveMapping(version("1.20.1", "2023-06-12T13:25:51+00:00"), null)).toBe("mojmap");
        expect(await resolveMapping(version("1.20.1", "2023-06-12T13:25:51+00:00"), "none")).toBe("none");
    });
});
