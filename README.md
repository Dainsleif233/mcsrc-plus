# [https://mcsrc.jsumc.fun/](https://mcsrc.jsumc.fun/)

[FabricMC/mcsrc](https://github.com/FabricMC/mcsrc)（[mcsrc.dev](https://mcsrc.dev)）的分叉，一个在线查看 Minecraft 源码的工具。
上游只反编译有 Mojang 映射或未混淆的版本；本分叉的目标是覆盖所有 Minecraft Java 版本，并允许选择用哪套社区映射阅读。

注意：本项目与 Mojang、Microsoft 没有任何关联，不分发任何 Minecraft 代码或编译后的字节码。Minecraft JAR 由你的浏览器直接从 Mojang 服务器下载。

## 与上游的区别

| | 上游 mcsrc | mcsrc-plus |
| --- | --- | --- |
| 映射 | 仅 Mojang 官方映射 | 每个版本可选：Mojmap、Yarn、Feather、Legacy Yarn、MCP、SRG 或不使用映射（见[映射](#映射)） |
| 版本 | 有 Mojang 映射的版本，以及未混淆的版本 | Mojang 版本清单中的全部版本，最早到 Classic（Feather 覆盖 c0.0.13a_03 – 1.14.4） |
| 差异对比 | 版本对版本 | 两侧各自选择版本和映射，可以对比同一版本在不同映射下的结果 |
| 导出 patch | — | 在对比视图中勾选变更的类（默认为已在标签页打开的类），导出 git 格式的 unified diff，可直接 `git apply`；导出时提示传播 patch 可能违反 EULA |
| 永久链接 | `<version>` | `<version>@<mapping>`；不带映射的旧链接仍可用，使用该版本的默认映射 |
| JAR 加载 | 选中版本后直接下载 | 每次下载前用卡片询问，显示进度和排队中的 JAR；加载失败时显示失败的步骤和地址，并可重试 |
| Forge 名称 | — | 1.17+ 的 SRG 使用 Mojang 类名加 SRG 成员名，与 Forge 运行时一致 |
| 语言 | 英文 | 中文界面（Ant Design、dayjs、Monaco 均已本地化），技术术语保留英文 |
| 工具链 | npm，Cloudflare（Wrangler） | pnpm；GitHub Actions 构建并跑 e2e 测试，通过后发布到 `pages` 分支，由 ESA Pages 部署 |

首页会显示站点构建时的提交和构建时间。

### 部署要求

反编译 worker 使用 `SharedArrayBuffer`，因此每个页面都必须返回 `Cross-Origin-Opener-Policy: same-origin` 和
`Cross-Origin-Embedder-Policy: require-corp`。开发和预览服务器已经设置；ESA Pages 上通过响应头规则添加。

## 本地构建

先用 Gradle 构建 Java 项目：

- `cd java`
- `./gradlew build`

然后运行网页应用：

- 安装 [pnpm](https://pnpm.io/installation)，它会自行下载 `package.json` 中固定的 Node.js 版本（`devEngines.runtime`）
- `pnpm install`
- `pnpm run dev`

## 映射

选好 Minecraft 版本后，再选择用于反混淆的映射（差异对比中两侧各自选择版本和映射）。映射注册表位于
`src/logic/mappings/MappingSets.ts`。

| Id | 映射 | 版本 | 来源 |
| --- | --- | --- | --- |
| `mojmap` | Mojang 官方映射 | 1.14.4、19w36a – 1.21.11 | Mojang 版本清单（`client_mappings` / `server_mappings`） |
| `yarn` | [Yarn](https://github.com/FabricMC/yarn) | 18w49a – 1.21.11 | `meta.fabricmc.net`、`maven.fabricmc.net` |
| `feather` | [Ornithe Feather](https://github.com/OrnitheMC/feather)（gen2） | c0.0.13a_03（Classic、Indev、Infdev、Alpha、Beta）– 1.14.4 | `meta.ornithemc.net`、`maven.ornithemc.net` |
| `legacy-yarn` | [Legacy Fabric Yarn](https://github.com/Legacy-Fabric/yarn) | 1.3 – 1.13.2 | `meta.legacyfabric.net`、`repo.legacyfabric.net` |
| `mcp` | 基于 SRG 的 MCP 名称 | 1.6.4 – 1.16.5 中的部分版本 | `maven.minecraftforge.net`（`mcp_stable` / `mcp_snapshot`） |
| `srg` | Forge SRG 名称 | 1.6.4 – 1.21.11 中的部分版本 | `maven.minecraftforge.net`（`mcp` / `mcp_config`） |
| `none` | 不使用映射 | 全部版本；未混淆版本只有这一项 | — |

一个版本有多套映射时，优先使用你上次选择的映射（如果可用），否则按 mojmap、yarn、feather、legacy-yarn、mcp、srg、none
的顺序取第一个。永久链接以 `<version>@<mapping>` 携带映射（例如 `/2/1.12.2@feather/net/minecraft/client/Minecraft`），
不带映射的链接使用该版本的默认映射。

MCP 名称优先取同一 Minecraft 版本的 `mcp_stable` 导出，其次是该版本最新的 `mcp_snapshot`，再其次是同一次版本线中最新的导出
（例如 1.12.2 使用 `1.12` 的导出）。类名保留 SRG 中的名称。

所有映射文件都由浏览器直接从原始来源下载。本项目不托管、不分发任何映射或重映射后的代码。

## 致谢

使用的库和工具：

- 常量反内联：[Unpick](https://github.com/FabricMC/unpick)
- 反编译器：[Vineflower](https://github.com/Vineflower/vineflower)
- Vineflower 的 Wasm 编译：[@run-slicer/vf](https://www.npmjs.com/package/@run-slicer/vf)

映射（运行时从原始来源获取，不重新分发）：

- Mojang 官方映射，© Mojang/Microsoft，按其映射文件许可使用
- [Yarn](https://github.com/FabricMC/yarn)，FabricMC 及贡献者，CC0 1.0
- [Legacy Fabric Yarn](https://github.com/Legacy-Fabric/yarn)，Legacy Fabric 及贡献者，CC0 1.0
- [Feather](https://github.com/OrnitheMC/feather)，OrnitheMC 及贡献者，CC0 1.0
- [MCPConfig](https://github.com/MinecraftForge/MCPConfig) SRG 数据，© Forge Development LLC，zlib 风格许可
  （见 MCPConfig 仓库）；经典 MCP SRG 文件与 MCP 名称（`maven.minecraftforge.net` 上的 `mcp`、`mcp_stable`、`mcp_snapshot`）
  来自 Mod Coder Pack 团队和 MCPBot 社区，归其作者所有

`./src/ui/intellij-icons/` 包含来自 [IntelliJ Platform](https://intellij-icons.jetbrains.design) 的图标，以 Apache 2.0 许可授权。
