import { ExportOutlined } from "@ant-design/icons";
import { Alert, Button, Checkbox, Empty, Flex, Input, Modal, Progress, Tag, Tooltip, Typography, message } from "antd";
import { useMemo, useRef, useState } from "react";
import { getDiffChanges, type ChangeInfo } from "../../logic/Diff";
import { exportDiffPatch, type PatchExportProgress } from "../../logic/PatchExport";
import { openTabs } from "../../logic/State";
import { useObservable } from "../../utils/UseObservable";
import type { ClassFilePath } from "../../utils/Names";

const STATE_LABELS: Record<ChangeInfo["state"], { text: string; color: string; }> = {
    added: { text: "新增", color: "success" },
    deleted: { text: "删除", color: "error" },
    modified: { text: "修改", color: "processing" },
};

function downloadText(text: string, fileName: string) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/x-diff" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
}

export const DiffPatchExportButton = () => {
    const diffChanges = useMemo(() => getDiffChanges(), []);
    const changes = useObservable(diffChanges);
    const [open, setOpen] = useState(false);

    return (
        <>
            <Tooltip title="导出 patch">
                <Button
                    icon={<ExportOutlined />}
                    aria-label="导出 patch"
                    disabled={!changes || changes.size === 0}
                    onClick={() => setOpen(true)}
                />
            </Tooltip>
            {open && changes && <DiffPatchExportModal changes={changes} onClose={() => setOpen(false)} />}
        </>
    );
};

const DiffPatchExportModal = ({ changes, onClose }: { changes: Map<ClassFilePath, ChangeInfo>; onClose: () => void; }) => {
    const files = useMemo(() => [...changes.keys()].sort(), [changes]);
    const [selected, setSelected] = useState<Set<ClassFilePath>>(() => {
        // Start with the changed classes that are open in tabs
        const openKeys = new Set(openTabs.value.map(tab => tab.key));
        return new Set(files.filter(file => openKeys.has(file)));
    });
    const [query, setQuery] = useState("");
    const [progress, setProgress] = useState<PatchExportProgress | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const [messageApi, messageCtx] = message.useMessage();

    const visibleFiles = useMemo(() => {
        const normalized = query.trim().toLowerCase();
        return normalized ? files.filter(file => file.toLowerCase().includes(normalized)) : files;
    }, [files, query]);
    const visibleSelected = visibleFiles.filter(file => selected.has(file)).length;
    const exporting = progress !== null;

    const toggle = (file: ClassFilePath, checked: boolean) => {
        setSelected(previous => {
            const next = new Set(previous);
            if (checked) next.add(file); else next.delete(file);
            return next;
        });
    };

    const toggleAll = (checked: boolean) => {
        setSelected(previous => {
            const next = new Set(previous);
            for (const file of visibleFiles) {
                if (checked) next.add(file); else next.delete(file);
            }
            return next;
        });
    };

    const startExport = async () => {
        const controller = new AbortController();
        abortRef.current = controller;
        const chosen = files.filter(file => selected.has(file)).map(file => ({ file, state: changes.get(file)!.state }));
        try {
            const { patch, fileName } = await exportDiffPatch(chosen, setProgress, controller.signal);
            if (patch === "") {
                void messageApi.info("所选类反编译后没有代码差异，未生成文件。");
            } else {
                downloadText(patch, fileName);
                onClose();
                return;
            }
        } catch (error) {
            if (!controller.signal.aborted) {
                void messageApi.error(`导出失败：${error instanceof Error ? error.message : String(error)}`);
            }
        } finally {
            abortRef.current = null;
        }
        setProgress(null);
    };

    const cancel = () => {
        if (abortRef.current) {
            abortRef.current.abort();
            setProgress(null);
        } else {
            onClose();
        }
    };

    return (
        <Modal
            open
            title="导出 patch"
            onCancel={cancel}
            mask={{ closable: !exporting }}
            footer={[
                <Button key="cancel" onClick={cancel}>{exporting ? "停止" : "取消"}</Button>,
                <Button key="export" type="primary" loading={exporting} disabled={selected.size === 0} onClick={() => void startExport()}>
                    导出 {selected.size} 个类
                </Button>,
            ]}
        >
            {messageCtx}
            <Flex vertical gap={12}>
                <Alert
                    type="warning"
                    showIcon
                    title="patch 文件包含反编译出的 Minecraft 源码。传播 patch 文件可能违反 Minecraft EULA，请仅供个人使用。"
                />
                {exporting ? (
                    <Flex vertical gap={4}>
                        <Typography.Text>正在反编译 {progress.done} / {progress.total}</Typography.Text>
                        <Progress percent={progress.total ? Math.floor(progress.done / progress.total * 100) : 0} />
                    </Flex>
                ) : (
                    <>
                        <Flex gap={8} align="center">
                            <Checkbox
                                checked={visibleFiles.length > 0 && visibleSelected === visibleFiles.length}
                                indeterminate={visibleSelected > 0 && visibleSelected < visibleFiles.length}
                                disabled={visibleFiles.length === 0}
                                onChange={event => toggleAll(event.target.checked)}
                            >
                                全选
                            </Checkbox>
                            <Input
                                allowClear
                                size="small"
                                placeholder="筛选类"
                                aria-label="筛选要导出的类"
                                value={query}
                                onChange={event => setQuery(event.target.value)}
                            />
                        </Flex>
                        <div className="patch-export-list" role="group" aria-label="要导出的类">
                            {visibleFiles.length > 0 ? visibleFiles.map(file => {
                                const state = STATE_LABELS[changes.get(file)!.state];
                                return (
                                    <Flex key={file} align="center" gap={6} className="patch-export-row">
                                        <Checkbox checked={selected.has(file)} onChange={event => toggle(file, event.target.checked)}>
                                            <span className="patch-export-name">{file.replace(/\.class$/, "")}</span>
                                        </Checkbox>
                                        <Tag color={state.color} style={{ marginInlineEnd: 0, marginInlineStart: "auto" }}>{state.text}</Tag>
                                    </Flex>
                                );
                            }) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="没有匹配的类" />}
                        </div>
                    </>
                )}
            </Flex>
        </Modal>
    );
};
