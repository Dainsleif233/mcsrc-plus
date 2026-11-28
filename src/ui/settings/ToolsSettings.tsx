import { CloseOutlined, FileTextOutlined, JavaOutlined } from "@ant-design/icons";
import { Button, Divider, Flex, Space, Tag, Typography } from "antd";
import { activeJavadocFile, deactivateJavadocFile } from "../../javadoc/Javadoc";
import JavadocFilePicker from "../../javadoc/JavadocFilePicker";
import { openLauncherMeta } from "../../logic/LauncherMeta";
import { useObservable } from "../../utils/UseObservable";
import { modalOpen } from "../JarDecompilerModal";

const ToolsSettings = ({ onClose }: { onClose: () => void }) => {
    const javadocFile = useObservable(activeJavadocFile);

    return (
        <Flex vertical gap="large">
            <Flex vertical align="flex-start" gap="middle">
                <Typography.Text strong>启动器元数据</Typography.Text>
                <Typography.Text type="secondary">
                    查看版本清单、库、启动参数和 Java 运行时下载。
                </Typography.Text>
                <Button
                    icon={<FileTextOutlined />}
                    onClick={() => {
                        onClose();
                        openLauncherMeta();
                    }}
                >
                    打开元数据浏览器
                </Button>
            </Flex>
            <Divider style={{ marginBlock: 0 }} />
            <Flex vertical gap="middle">
                <Space>
                    <Typography.Text strong>JavaDoc</Typography.Text>
                    {javadocFile && <Tag>已启用</Tag>}
                </Space>
                <Typography.Text type="secondary">
                    打开或新建 Tiny v2 或 Enigma 映射，或加载 Annotater 项目，以查看和编辑文档。
                </Typography.Text>
                <Flex wrap gap="small">
                    <JavadocFilePicker onOpen={onClose} />
                    {javadocFile && <Button icon={<CloseOutlined />} onClick={deactivateJavadocFile}>
                        退出 Javadoc 模式
                    </Button>}
                </Flex>
            </Flex>
            <Divider style={{ marginBlock: 0 }} />
            <Flex vertical align="flex-start" gap="middle">
                <Space>
                    <Typography.Text strong>反编译整个 JAR</Typography.Text>
                    <Tag color="orange">实验性</Tag>
                </Space>
                <Typography.Text type="secondary">
                    反编译所选 JAR 中的所有类，并缓存结果以便之后浏览。
                </Typography.Text>
                <Button
                    data-testid="jar-decompiler"
                    icon={<JavaOutlined />}
                    onClick={() => modalOpen.next(true)}
                >
                    配置反编译…
                </Button>
            </Flex>
        </Flex>
    );
};

export default ToolsSettings;
