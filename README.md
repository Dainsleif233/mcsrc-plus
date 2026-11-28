# [https://mcsrc.jsumc.fun/](https://mcsrc.jsumc.fun/)

Note: This project is not affiliated with Mojang or Microsoft in any way. It does NOT redistribute any Minecraft code or compiled bytecode. The minecraft jar is downloaded directly from Mojang's servers to your browser.

## How to build locally

First you must build the java project using Gradle.

- `cd java`
- `./gradlew build`

Then you can run the web app:

- Install [pnpm](https://pnpm.io/installation); it downloads the Node.js version pinned in `package.json` (`devEngines.runtime`) by itself
- `pnpm install`
- `pnpm run dev`

## Mapping sets

After picking a Minecraft version you can pick the mapping set used to deobfuscate it (in the diff view each side
picks its own version and mapping set). The registry lives in `src/logic/mappings/MappingSets.ts`.

| Id | Mapping set | Versions | Source |
| --- | --- | --- | --- |
| `mojmap` | Mojang official mappings | 1.14.4, 19w36a – 1.21.11 | Mojang version manifest (`client_mappings` / `server_mappings`) |
| `yarn` | [Yarn](https://github.com/FabricMC/yarn) | 18w49a – 1.21.11 | `meta.fabricmc.net`, `maven.fabricmc.net` |
| `feather` | [Ornithe Feather](https://github.com/OrnitheMC/feather) (gen2) | c0.0.13a_03 (classic, indev, infdev, alpha, beta) – 1.14.4 | `meta.ornithemc.net`, `maven.ornithemc.net` |
| `legacy-yarn` | [Legacy Fabric Yarn](https://github.com/Legacy-Fabric/yarn) | 1.3 – 1.13.2 | `meta.legacyfabric.net`, `repo.legacyfabric.net` |
| `mcp` | MCP names on top of SRG | selected versions 1.6.4 – 1.16.5 | `maven.minecraftforge.net` (`mcp_stable` / `mcp_snapshot`) |
| `srg` | Forge SRG ids | selected versions 1.6.4 – 1.21.11 | `maven.minecraftforge.net` (`mcp` / `mcp_config`) |
| `none` | No mappings | every version; the only option for unobfuscated versions | — |

When a version has several mapping sets, the one you picked last is used when available, otherwise the first of
mojmap, yarn, feather, legacy-yarn, mcp, srg, none. Permalinks carry the mapping set as `<version>@<mapping>`
(e.g. `/2/1.12.2@feather/net/minecraft/client/Minecraft`); links without it use the version's default mappings.

MCP names are taken from the `mcp_stable` export for the same Minecraft version, else the newest `mcp_snapshot` for it,
else the newest export within the same minor line (e.g. the `1.12` export for 1.12.2). Classes keep their SRG names.

All mapping files are downloaded client-side, directly from their original hosts, into your browser. This project
does not host or redistribute any mappings or remapped code.

## Credits

Libraries and tools used:

- Constant uninlining: [Unpick](https://github.com/FabricMC/unpick)
- Decompiler: [Vineflower](https://github.com/Vineflower/vineflower)
- Wasm compilation of Vineflower: [@run-slicer/vf](https://www.npmjs.com/package/@run-slicer/vf)

Mappings (fetched at runtime from their original hosts, not redistributed):

- Mojang official mappings, © Mojang/Microsoft, used under their license for the mappings file
- [Yarn](https://github.com/FabricMC/yarn) by FabricMC and contributors, CC0 1.0
- [Legacy Fabric Yarn](https://github.com/Legacy-Fabric/yarn) by Legacy Fabric and contributors, CC0 1.0
- [Feather](https://github.com/OrnitheMC/feather) by OrnitheMC and contributors, CC0 1.0
- [MCPConfig](https://github.com/MinecraftForge/MCPConfig) SRG data, © Forge Development LLC, zlib-style license
  (see the MCPConfig repository); classic MCP SRG files and MCP names (`mcp`, `mcp_stable`, `mcp_snapshot` on
  `maven.minecraftforge.net`) from the Mod Coder Pack team and the MCPBot community, credited to their authors

`./src/ui/intellij-icons/` includes icons from [IntelliJ Platform](https://intellij-icons.jetbrains.design), Licensed Apache 2.0.
