import { Divider, Flex, Radio, Space, Tag, Typography } from "antd";
import { activeJavadocFile } from "../../javadoc/Javadoc";
import { bytecode, displayLambdas, renderJavadoc, showClassHistoryIcons, showInheritanceIcons } from "../../logic/Settings";
import { useObservable } from "../../utils/UseObservable";
import { SettingSwitch } from "./SettingsControls";

type SourceDisplay = 'standard' | 'lambdas' | 'bytecode';

const CodeSettings = () => {
    const displayLambdasValue = useObservable(displayLambdas.observable);
    const bytecodeValue = useObservable(bytecode.observable);
    const javadocMode = useObservable(activeJavadocFile) !== null;
    let sourceDisplay: SourceDisplay = 'standard';

    if (bytecodeValue) {
        sourceDisplay = 'bytecode';
    } else if (displayLambdasValue) {
        sourceDisplay = 'lambdas';
    }

    const changeSourceDisplay = (value: SourceDisplay) => {
        // Clear the previous mode before enabling another to keep them mutually exclusive.
        displayLambdas.value = false;
        bytecode.value = false;

        if (value === 'lambdas') {
            displayLambdas.value = true;
        } else if (value === 'bytecode') {
            bytecode.value = true;
        }
    };

    return (
        <Flex vertical gap="large">
            <Flex vertical gap="middle">
                <Radio.Group
                    aria-label="反编译输出"
                    value={sourceDisplay}
                    onChange={event => changeSourceDisplay(event.target.value as SourceDisplay)}
                >
                    <Flex vertical gap="middle">
                        <Radio styles={{ icon: { alignSelf: 'flex-start', marginTop: 4 } }} value="standard">
                            <Flex vertical gap={4}>
                                <Space>标准源代码<Tag>默认</Tag></Space>
                                <Typography.Text type="secondary">反编译为 Java 源代码，支持稳定的永久链接。</Typography.Text>
                            </Flex>
                        </Radio>
                        <Radio styles={{ icon: { alignSelf: 'flex-start', marginTop: 4 } }} value="lambdas">
                            <Flex vertical gap={4}>
                                <span>带 lambda 名称的源代码</span>
                                <Typography.Text type="secondary">以行内注释形式包含生成的 lambda 名称。不支持永久链接。</Typography.Text>
                            </Flex>
                        </Radio>
                        <Radio styles={{ icon: { alignSelf: 'flex-start', marginTop: 4 } }} value="bytecode" disabled={javadocMode}>
                            <Flex vertical gap={4}>
                                <span>字节码</span>
                                <Typography.Text type="secondary">
                                    显示 JVM 指令而非 Java 源代码。不支持永久链接。
                                    {javadocMode && 'Javadoc 模式下不可用。'}
                                </Typography.Text>
                            </Flex>
                        </Radio>
                    </Flex>
                </Radio.Group>
            </Flex>
            <Divider style={{ marginBlock: 0 }} />
            <Flex vertical gap="middle">
                {javadocMode && <SettingSwitch setting={renderJavadoc} title="渲染 Javadoc" description="显示格式化后的文档注释，而非原始 Markdown。" />}
                <SettingSwitch setting={showInheritanceIcons} title="继承图标" description="在声明旁添加可点击的标记，用于跳转到父类型和重写方法。" />
                <SettingSwitch setting={showClassHistoryIcons} title="类历史图标" description="在类声明旁添加可点击的标记，用于浏览该类在各 Minecraft 版本中的历史。" />
            </Flex>
        </Flex>
    );
};

export default CodeSettings;
