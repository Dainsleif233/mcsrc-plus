import {
    AlignLeftOutlined,
    CodeOutlined,
    DownOutlined,
    FileTextOutlined,
    SortAscendingOutlined,
    SplitCellsOutlined,
    UpOutlined,
} from "@ant-design/icons";
import { Button, Tooltip } from "antd";
import { type CSSProperties, useMemo } from "react";
import { getDiffChanges } from "../../logic/Diff";
import { isDecompiling } from "../../logic/Decompiler";
import {bytecode, sortDiff, unifiedDiff} from "../../logic/Settings";
import { selectedFile } from "../../logic/State";
import { openCodeTab } from "../../logic/tabs";
import { useObservable } from "../../utils/UseObservable";
import { DiffPatchExportButton } from "./DiffPatchExport";
import {
    jumpWithinCurrentFile,
    pendingDiffJump,
    type DiffDirection
} from "./DiffNavigation";

export const DiffNavigationButtons = () => {
    const diffChanges = useMemo(() => getDiffChanges(), []);
    const currentFile = useObservable(selectedFile);
    const loading = useObservable(isDecompiling);
    const changes = useObservable(diffChanges);
    const changedFiles = useMemo(() => changes ? [...changes.keys()] : [], [changes]);

    const jumpDiff = (direction: DiffDirection) => {
        if (jumpWithinCurrentFile(direction)) return;

        if (changedFiles.length === 0) return;

        const currentIndex = currentFile ? changedFiles.indexOf(currentFile) : -1;
        const targetIndex = currentIndex === -1
            ? direction === 1 ? 0 : changedFiles.length - 1
            : currentIndex + direction;
        const targetFile = changedFiles[targetIndex];

        if (!targetFile) return;

        pendingDiffJump.next(direction);
        openCodeTab(targetFile);
    };

    return (
        <>
            <Tooltip title="上一处差异">
                <Button
                    icon={<UpOutlined />}
                    aria-label="上一处差异"
                    disabled={loading || changedFiles.length === 0}
                    onClick={() => jumpDiff(-1)}
                />
            </Tooltip>
            <Tooltip title="下一处差异">
                <Button
                    icon={<DownOutlined />}
                    aria-label="下一处差异"
                    disabled={loading || changedFiles.length === 0}
                    onClick={() => jumpDiff(1)}
                />
            </Tooltip>
        </>
    );
};

export const DiffViewModeButtons = () => {
    const diffChanges = useMemo(() => getDiffChanges(), []);
    const isUnifiedDiff = useObservable(unifiedDiff.observable);
    const isBytecode = useObservable(bytecode.observable);
    const currentFile = useObservable(selectedFile);
    const changes = useObservable(diffChanges);
    const currentChange = currentFile ? changes?.get(currentFile) : undefined;
    const hasNoLineChanges = currentChange?.state === "modified"
        && currentChange.additions === 0
        && currentChange.deletions === 0;

    return (
        <>
            <Tooltip title={isUnifiedDiff ? "切换到并排差异视图" : "切换到统一差异视图"}>
                <Button
                    icon={isUnifiedDiff ? <SplitCellsOutlined /> : <AlignLeftOutlined />}
                    onClick={() => unifiedDiff.value = !unifiedDiff.value}
                    aria-label={isUnifiedDiff ? "切换到并排差异视图" : "切换到统一差异视图"}
                    aria-pressed={isUnifiedDiff}
                />
            </Tooltip>
            <Tooltip title={getBytecodeTooltip(isBytecode, hasNoLineChanges)}>
                <Button
                    type={isBytecode ? "primary" : "default"}
                    icon={isBytecode ? <FileTextOutlined /> : <CodeOutlined />}
                    onClick={() => bytecode.value = !bytecode.value}
                    aria-label={isBytecode ? "显示反编译代码" : "显示字节码"}
                    aria-pressed={isBytecode}
                    style={hasNoLineChanges ? noLineChangesBytecodeStyle : undefined}
                />
            </Tooltip>
            <DiffPatchExportButton />
        </>
    );
};

export const DiffSortButton = () => {
    const isSort = useObservable(sortDiff.observable);

    return (
        <span style={{ flexShrink: 0 }}>
            <Tooltip title={isSort ? "按文件名排序" : "按变更排序"}>
                <Button
                    type={isSort ? "primary" : "default"}
                    icon={<SortAscendingOutlined />}
                    onClick={() => sortDiff.value = !sortDiff.value}
                    aria-label={isSort ? "按文件名排序" : "按变更排序"}
                    aria-pressed={isSort}
                />
            </Tooltip>
        </span>
    );
};

const noLineChangesBytecodeStyle: CSSProperties = {
    borderColor: "var(--ant-color-success)",
    boxShadow: "0 0 0 2px var(--ant-color-success-bg)",
    color: "var(--ant-color-success)"
};

function getBytecodeTooltip(isBytecode: boolean, hasNoLineChanges: boolean) {
    if (hasNoLineChanges) {
        return isBytecode
            ? "显示反编译代码。此文件仅字节码有变化。"
            : "显示字节码。此文件仅字节码有变化。";
    }

    return isBytecode ? "显示反编译代码" : "显示字节码";
}
