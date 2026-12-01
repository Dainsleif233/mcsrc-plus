import { Button, Card, Flex, Progress, Typography } from "antd";
import { DownloadOutlined, ReloadOutlined } from "@ant-design/icons";
import { animationFrameScheduler, auditTime } from "rxjs";
import {
    approveJarDownload, failedJarDownloads, minecraftLoadProgress, pendingJarDownloads, queuedMinecraftJars, retryJarDownload,
    type MinecraftLoadProgress,
} from "../logic/MinecraftApi";
import { getMappingSet, type MappingId } from "../logic/mappings/MappingSets";
import { useObservable } from "../utils/UseObservable";

const stageLabels: Record<MinecraftLoadProgress["stage"], string> = {
    downloading: "下载中",
    waiting: "等待重映射",
    remapping: "重映射中",
    opening: "打开中",
};

const displayedLoadProgress = minecraftLoadProgress.pipe(auditTime(0, animationFrameScheduler));

const JarName = ({ version, mapping }: { version: string; mapping: MappingId }) => {
    const label = getMappingSet(mapping).label;
    return (
        <Typography.Text ellipsis={{ tooltip: `Minecraft ${version} (${label})` }} style={{ flex: 1, minWidth: 0 }}>
            Minecraft {version}
            <Typography.Text type="secondary"> ({label})</Typography.Text>
        </Typography.Text>
    );
};

const statusStyle = { flexShrink: 0, whiteSpace: "nowrap" } as const;

/**
 * Minecraft jar downloads in one place: jars waiting for the user to press Download (unless automatic
 * downloads are on), the jars being downloaded, remapped or opened, and the ones queued after them.
 */
const JarDownloadPrompt = () => {
    const pending = useObservable(pendingJarDownloads) ?? [];
    const loading = useObservable(displayedLoadProgress) ?? [];
    const queued = useObservable(queuedMinecraftJars) ?? [];
    const failed = useObservable(failedJarDownloads) ?? [];
    if (pending.length === 0 && loading.length === 0 && queued.length === 0 && failed.length === 0) return null;

    return (
        <Card
            size="small"
            title="Minecraft JAR"
            style={{ position: "fixed", right: 24, bottom: 24, zIndex: 1000, width: 400, maxWidth: "calc(100vw - 48px)", boxShadow: "0 6px 16px rgba(0, 0, 0, 0.2)" }}
        >
            <Flex vertical gap="small">
                {loading.map(progress => (
                    <div key={`loading-${progress.version}@${progress.mapping}`} role="status" aria-label={`${stageLabels[progress.stage]} Minecraft ${progress.version}`}>
                        <Flex justify="space-between" gap="middle">
                            <JarName version={progress.version} mapping={progress.mapping} />
                            <Typography.Text type="secondary" style={statusStyle}>{stageLabels[progress.stage]}</Typography.Text>
                        </Flex>
                        <Progress
                            percent={progress.percent}
                            size="small"
                            format={value => `${Math.round(value ?? 0)}%`}
                            styles={{ track: { transition: "none" } }}
                        />
                    </div>
                ))}
                {queued.map(item => (
                    <Flex key={`queued-${item.version}@${item.mapping}`} justify="space-between" gap="middle">
                        <JarName version={item.version} mapping={item.mapping} />
                        <Typography.Text type="secondary" style={statusStyle}>排队中</Typography.Text>
                    </Flex>
                ))}
                {failed.map(item => (
                    <div key={`failed-${item.key}`} role="alert">
                        <Flex align="center" justify="space-between" gap="middle">
                            <JarName version={item.version} mapping={item.mapping} />
                            <Button
                                danger
                                icon={<ReloadOutlined />}
                                aria-label={`重试 Minecraft ${item.version}`}
                                style={{ flexShrink: 0 }}
                                onClick={() => retryJarDownload(item.key)}
                            >
                                重试
                            </Button>
                        </Flex>
                        <Typography.Text type="danger" style={{ fontSize: 12, wordBreak: "break-all" }}>
                            加载失败：{item.message}
                        </Typography.Text>
                    </div>
                ))}
                {pending.map(item => (
                    <Flex key={item.key} align="center" justify="space-between" gap="middle">
                        <JarName version={item.version} mapping={item.mapping} />
                        <Button
                            type="primary"
                            icon={<DownloadOutlined />}
                            aria-label={`下载 Minecraft ${item.version}`}
                            style={{ flexShrink: 0 }}
                            onClick={() => approveJarDownload(item.key)}
                        >
                            下载
                        </Button>
                    </Flex>
                ))}
            </Flex>
        </Card>
    );
};

export default JarDownloadPrompt;
