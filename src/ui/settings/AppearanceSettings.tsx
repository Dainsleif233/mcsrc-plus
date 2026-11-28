import { DesktopOutlined, MoonOutlined, SunOutlined } from "@ant-design/icons";
import { Flex, Segmented } from "antd";
import { compactPackages, enableTabs, tabPersistance, theme, type ThemeMode } from "../../logic/Settings";
import { useObservable } from "../../utils/UseObservable";
import { SettingSwitch } from "./SettingsControls";

const AppearanceSettings = () => {
    const tabsEnabled = useObservable(enableTabs.observable);

    return (
        <Flex vertical gap="large">
            <ThemeOption />
            <Flex vertical gap="middle">
                <SettingSwitch setting={enableTabs} title="在标签页中打开文件" description="每个打开的类都使用单独的标签页，便于在文件之间切换。" />
                <SettingSwitch setting={tabPersistance} title="恢复打开的标签页" description="重新加载页面时，重新打开相同的文件并回到当前标签页。" disabled={!tabsEnabled} />
                <SettingSwitch setting={compactPackages} title="紧凑显示包" description="将只有单个子包的包链显示在同一行，例如 net/minecraft/client。" />
            </Flex>
        </Flex>
    );
};

const ThemeOption = () => {
    const value = useObservable(theme.observable);

    return (
        <Flex vertical gap="small">
            <span id="settings-theme-label">主题</span>
            <Segmented<ThemeMode>
                aria-labelledby="settings-theme-label"
                block
                value={value}
                onChange={value => theme.value = value}
                options={[
                    { value: 'light', label: '浅色', icon: <SunOutlined aria-hidden="true" /> },
                    { value: 'system', label: '跟随系统', icon: <DesktopOutlined aria-hidden="true" /> },
                    { value: 'dark', label: '深色', icon: <MoonOutlined aria-hidden="true" /> },
                ]}
            />
        </Flex>
    );
};

export default AppearanceSettings;
