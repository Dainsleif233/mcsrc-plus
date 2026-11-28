import { Button, Card, Flex, Typography } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import { approveJarDownload, pendingJarDownloads } from "../logic/MinecraftApi";
import { getMappingSet } from "../logic/mappings/MappingSets";
import { useObservable } from "../utils/UseObservable";

/** Asks before downloading a Minecraft jar, unless automatic downloads are enabled in settings. */
const JarDownloadPrompt = () => {
    const pending = useObservable(pendingJarDownloads) ?? [];
    if (pending.length === 0) return null;

    return (
        <Card
            size="small"
            title="Download Minecraft JAR"
            style={{ position: "fixed", right: 24, bottom: 24, zIndex: 1000, maxWidth: 360, boxShadow: "0 6px 16px rgba(0, 0, 0, 0.2)" }}
        >
            <Flex vertical gap="small">
                {pending.map(item => (
                    <Flex key={item.key} align="center" justify="space-between" gap="middle">
                        <Typography.Text>
                            Minecraft {item.version}
                            <Typography.Text type="secondary"> ({getMappingSet(item.mapping).label})</Typography.Text>
                        </Typography.Text>
                        <Button
                            type="primary"
                            icon={<DownloadOutlined />}
                            aria-label={`Download Minecraft ${item.version}`}
                            onClick={() => approveJarDownload(item.key)}
                        >
                            Download
                        </Button>
                    </Flex>
                ))}
            </Flex>
        </Card>
    );
};

export default JarDownloadPrompt;
