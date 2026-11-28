import { Flex } from "antd";
import { autoDownloadJars, autoJarIndex, preferWasmDecompiler } from "../../logic/Settings";
import { SettingSwitch } from "./SettingsControls";

const PerformanceSettings = () => (
    <Flex vertical gap="middle">
        <SettingSwitch setting={autoDownloadJars} title="自动下载 JAR" description="选择版本或映射后立即下载 Minecraft JAR。关闭后需要先点击“下载”；之前下载过的 JAR 仍会直接打开。" />
        <SettingSwitch setting={autoJarIndex} title="自动索引类" description="扫描 JAR 以生成文件树图标、层级导航和 Javadoc 符号。关闭后，搜索和引用查找仍可按需建立索引。" />
        <SettingSwitch setting={preferWasmDecompiler} title="优先使用 WASM 反编译器" description="可用时使用 WebAssembly 而非 JavaScript，可能会提升反编译速度。" />
    </Flex>
);

export default PerformanceSettings;
