import { Button, Card, Flex, Progress, Typography } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import { animationFrameScheduler, auditTime } from "rxjs";
import {
    approveJarDownload, minecraftLoadProgress, pendingJarDownloads, queuedMinecraftJars, type MinecraftLoadProgress,
} from "../logic/MinecraftApi";
import { getMappingSet, type MappingId } from "../logic/mappings/MappingSets";
import { useObservable } from "../utils/UseObservable";

const stageLabels: Record<MinecraftLoadProgress["stage"], string> = {
    downloading: "Downloading",
    remapping: "Remapping",
    opening: "Opening",
};

const displayedLoadProgress = minecraftLoadProgress.pipe(auditTime(0, animationFrameScheduler));

const JarName = ({ version, mapping }: { version: string; mapping: MappingId }) => (
    <Typography.Text>
        Minecraft {version}
        <Typography.Text type="secondary"> ({getMappingSet(mapping).label})</Typography.Text>
    </Typography.Text>
);

/**
 * Minecraft jar downloads in one place: jars waiting for the user to press Download (unless automatic
 * downloads are on), the jar being downloaded, remapped or opened, and the ones queued after it.
 */
const JarDownloadPrompt = () => {
    const pending = useObservable(pendingJarDownloads) ?? [];
    const progress = useObservable(displayedLoadProgress);
    const queued = useObservable(queuedMinecraftJars) ?? [];
    if (pending.length === 0 && !progress && queued.length === 0) return null;

    return (
        <Card
            size="small"
            title="Minecraft JARs"
            style={{ position: "fixed", right: 24, bottom: 24, zIndex: 1000, width: 360, boxShadow: "0 6px 16px rgba(0, 0, 0, 0.2)" }}
        >
            <Flex vertical gap="small">
                {progress && (
                    <div role="status" aria-label={`${stageLabels[progress.stage]} Minecraft ${progress.version}`}>
                        <Flex justify="space-between" gap="middle">
                            <JarName version={progress.version} mapping={progress.mapping} />
                            <Typography.Text type="secondary">{stageLabels[progress.stage]}</Typography.Text>
                        </Flex>
                        <Progress
                            percent={progress.percent}
                            size="small"
                            format={value => `${Math.round(value ?? 0)}%`}
                            styles={{ track: { transition: "none" } }}
                        />
                    </div>
                )}
                {queued.map(item => (
                    <Flex key={`queued-${item.version}@${item.mapping}`} justify="space-between" gap="middle">
                        <JarName version={item.version} mapping={item.mapping} />
                        <Typography.Text type="secondary">Queued</Typography.Text>
                    </Flex>
                ))}
                {pending.map(item => (
                    <Flex key={item.key} align="center" justify="space-between" gap="middle">
                        <JarName version={item.version} mapping={item.mapping} />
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
