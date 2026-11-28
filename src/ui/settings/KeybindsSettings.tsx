import { UndoOutlined } from "@ant-design/icons";
import { Button, Flex, Space, Tooltip, Typography } from "antd";
import { useEffect, type FC } from "react";
import { capturingKeybind, rawKeydownEvent } from "../../logic/Keybinds";
import { focusSearch, showStructure, type KeybindSetting, type KeybindValue } from "../../logic/Settings";
import { useObservable } from "../../utils/UseObservable";

const KeybindsSettings = () => (
    <Flex vertical gap="large">
        <KeybindOption setting={focusSearch} title="聚焦搜索" description="将光标移到侧边栏搜索框，以查找类、方法或字段。" captureId="focus_search" />
        <KeybindOption setting={showStructure} title="显示结构" description="打开当前类的大纲，快速跳转到其字段和方法。" captureId="show_structure" />
    </Flex>
);

interface KeybindOptionProps {
    setting: KeybindSetting;
    title: string;
    description: string;
    captureId: string;
}

const KeybindOption: FC<KeybindOptionProps> = ({ setting, title, description, captureId }) => {
    const value = useObservable(setting.observable);
    const capturing = useObservable(capturingKeybind);
    const isCapturing = capturing === captureId;

    useEffect(() => {
        if (!isCapturing) {
            return;
        }

        const subscription = rawKeydownEvent.subscribe((event) => {
            event.preventDefault();

            if (event.key === 'Escape') {
                capturingKeybind.next(null);
                return;
            }

            const modifierKeys = ['Control', 'Alt', 'Shift', 'Meta'];
            if (!modifierKeys.includes(event.key)) {
                setting.setFromEvent(event);
                capturingKeybind.next(null);
            }
        });

        return () => {
            subscription.unsubscribe();

            if (capturingKeybind.value === captureId) {
                capturingKeybind.next(null);
            }
        };
    }, [isCapturing, captureId, setting]);

    const startCapture = () => {
        if (capturingKeybind.value === null) {
            capturingKeybind.next(captureId);
        }
    };

    const formatKeybind = (keybind: KeybindValue | undefined): string => {
        if (!keybind) return '未设置';
        return keybind.split('+').map(k => {
            if (k == ' ') return '<space>';
            const key = k.trim();
            return key.charAt(0).toUpperCase() + key.slice(1);
        }).join('+');
    };

    return (
        <Flex align="center" justify="space-between" gap="middle">
            <Flex vertical gap={4} style={{ flex: 1, minWidth: 0 }}>
                <span>{title}</span>
                <Typography.Text type="secondary" id={`${captureId}-description`}>{description}</Typography.Text>
            </Flex>
            <Space.Compact style={{ flexShrink: 0 }}>
                <Button
                    aria-label={`更改“${title}”快捷键`}
                    aria-describedby={`${captureId}-description`}
                    onClick={startCapture}
                    type={isCapturing ? 'primary' : 'default'}
                >
                    {isCapturing ? '请按下按键...' : formatKeybind(value)}
                </Button>
                <Tooltip title="恢复默认">
                    <Button
                        icon={<UndoOutlined aria-hidden="true" />}
                        onClick={() => setting.reset()}
                        aria-label={`重置“${title}”快捷键`}
                    />
                </Tooltip>
            </Space.Compact>
        </Flex>
    );
};

export default KeybindsSettings;
