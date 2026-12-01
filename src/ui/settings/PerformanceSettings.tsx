import { Flex } from "antd";
import {
    autoDownloadJars, autoJarIndex, compressRemappedJars, persistStorage, preferWasmDecompiler, reuseDecompressedClasses,
} from "../../logic/Settings";
import { SettingSwitch } from "./SettingsControls";

const PerformanceSettings = () => (
    <Flex vertical gap="middle">
        <SettingSwitch setting={autoDownloadJars} title="自动下载 JAR" description="选择版本或映射后立即下载 Minecraft JAR。关闭后需要先点击“下载”；之前下载过的 JAR 仍会直接打开。" />
        <SettingSwitch setting={autoJarIndex} title="自动索引类" description="扫描 JAR 以生成文件树图标、层级导航和 Javadoc 符号。关闭后，搜索和引用查找仍可按需建立索引。" />
        <SettingSwitch setting={preferWasmDecompiler} title="优先使用 WASM 反编译器" description="可用时使用 WebAssembly 而非 JavaScript，可能会提升反编译速度。" />
        <SettingSwitch setting={persistStorage} title="持久保存缓存" description="请求浏览器在存储空间不足时也不要清除已下载和重映射的 JAR。浏览器可能拒绝或询问你。" />
        <SettingSwitch setting={reuseDecompressedClasses} title="重映射时复用解压结果" description="索引时解压的类直接用于重映射，不再解压第二遍。更快，但重映射期间多占用约一个 JAR 解压后大小的内存。" />
        <SettingSwitch setting={compressRemappedJars} title="压缩重映射缓存" description="压缩重映射后的 JAR 再缓存，占用空间更小，但重映射和打开会稍慢。只影响之后新生成的缓存。" />
    </Flex>
);

export default PerformanceSettings;
