import { CaretDownFilled, CheckOutlined, CloseOutlined, DeleteOutlined, EditOutlined, FolderAddOutlined, FolderOpenOutlined, MenuFoldOutlined, MenuUnfoldOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Badge, Button, Dropdown, Flex, Input, Modal, Space, Tooltip, Tree, theme } from "antd";
import { useEffect, useState, type Key } from "react";
import { MoveUnpickFileModal } from "./MoveUnpickFileModal";
import { folderTree } from "./UnpickFolderTree";
import { entryName, parentPath } from "./UnpickFiles";
import type { useUnpickEditor } from "./useUnpickEditor";

type UnpickFileListProps = Pick<ReturnType<typeof useUnpickEditor>,
    "busy" | "files" | "folders" | "selectedPath" | "nameEdit" | "setNameEdit" |
    "selectEntry" | "refresh" | "submitName" | "moveFile" | "deleteFile"
>;

function parentFolders(path: string) {
    const parents: string[] = [];
    for (let parent = parentPath(path); parent; parent = parentPath(parent)) {
        parents.push(parent);
    }
    return parents;
}

export function UnpickFileList({
    busy,
    files,
    folders,
    selectedPath,
    nameEdit,
    setNameEdit,
    selectEntry,
    refresh,
    submitName,
    moveFile,
    deleteFile,
}: UnpickFileListProps) {
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [search, setSearch] = useState("");
    const [searchExpandedKeys, setSearchExpandedKeys] = useState<Key[]>();
    const [expandedKeys, setExpandedKeys] = useState<Key[]>([]);
    const [movePath, setMovePath] = useState<string>();
    const [modal, modalContext] = Modal.useModal();
    const { token } = theme.useToken();

    useEffect(() => {
        const parents = parentFolders(selectedPath ?? "");
        setExpandedKeys(keys => parents.every(path => keys.includes(path)) ? keys : [...new Set([...keys, ...parents])]);
    }, [selectedPath]);

    const query = search.trim().toLowerCase();
    const visibleFiles = query ? files.filter(file => file.path.toLowerCase().includes(query)) : files;
    let visibleFolders = folders;
    if (query) {
        const ancestors = new Set(visibleFiles.flatMap(file => parentFolders(file.path)));
        visibleFolders = folders.filter(path => ancestors.has(path));
    }

    const children = folderTree(visibleFolders, path => (
        <Dropdown
            disabled={busy}
            trigger={["contextMenu"]}
            menu={{
                "aria-label": path,
                items: [
                    { key: "directory", label: "新建文件夹", icon: <FolderAddOutlined /> },
                    { key: "file", label: "新建文件", icon: <PlusOutlined /> },
                ],
                onClick: ({ key, domEvent }) => {
                    domEvent.stopPropagation();
                    selectEntry(path);
                    setNameEdit({ kind: key === "directory" ? "directory" : "file", name: "" });
                },
            }}
        >
            <span title={path} style={{ display: "block" }}>{entryName(path)}</span>
        </Dropdown>
    ));
    for (const file of visibleFiles) {
        children.get(parentPath(file.path))?.push({
            key: file.path,
            isLeaf: true,
            title: (
                <Dropdown
                    disabled={busy}
                    trigger={["contextMenu"]}
                    menu={{ items: [
                        {
                            key: "rename",
                            label: "重命名文件",
                            icon: <EditOutlined />,
                            onClick: ({ domEvent }) => {
                                domEvent.stopPropagation();
                                selectEntry(file.path);
                                setNameEdit({ kind: "file", name: entryName(file.path), originalPath: file.path });
                            },
                        },
                        {
                            key: "move",
                            label: "移动文件…",
                            icon: <FolderOpenOutlined />,
                            disabled: folders.length === 0,
                            onClick: ({ domEvent }) => {
                                domEvent.stopPropagation();
                                setMovePath(file.path);
                            },
                        },
                        {
                            key: "delete",
                            label: "删除文件",
                            icon: <DeleteOutlined />,
                            danger: true,
                            onClick: ({ domEvent }) => {
                                domEvent.stopPropagation();
                                modal.confirm({
                                    title: `删除 ${file.path}？`,
                                    okText: "删除",
                                    okButtonProps: { danger: true },
                                    onOk: () => deleteFile(file.path),
                                });
                            },
                        },
                    ] }}
                >
                    <span title={file.path} style={{ display: "block", color: file.invalid ? token.colorError : undefined }}>
                        {entryName(file.path)}
                        {file.unsaved && (
                            <Tooltip title="有未保存的更改" placement="right">
                                <Badge status="warning" role="status" aria-label="有未保存的更改" style={{ marginInlineStart: 4 }} />
                            </Tooltip>
                        )}
                    </span>
                </Dropdown>
            ),
        });
    }
    const nameLabel = nameEdit?.kind === "directory" ? "文件夹" : "文件";

    return (
        <>
            {modalContext}
            {movePath && (
                <MoveUnpickFileModal
                    path={movePath}
                    folders={folders}
                    onCancel={() => setMovePath(undefined)}
                    onMove={destination => {
                        setMovePath(undefined);
                        moveFile(movePath, destination);
                    }}
                />
            )}
            <Flex vertical gap={4} style={{ width: sidebarOpen ? "min(220px, 45%)" : 24, flexShrink: 0, overflow: "auto" }}>
                <Flex align="center" vertical={!sidebarOpen} wrap={sidebarOpen ? "wrap" : undefined} gap={sidebarOpen ? 0 : 4}>
                    <Tooltip title={sidebarOpen ? "隐藏文件" : "显示文件"}>
                        <Button
                            type="text"
                            size="small"
                            icon={sidebarOpen ? <MenuFoldOutlined /> : <MenuUnfoldOutlined />}
                            aria-label="切换 Unpick 文件侧边栏"
                            aria-expanded={sidebarOpen}
                            onClick={() => setSidebarOpen(open => !open)}
                        />
                    </Tooltip>
                    {sidebarOpen && <>
                        <Tooltip title="选择顶层目录">
                            <Button type="text" size="small" aria-label="选择顶层目录" disabled={busy}
                                style={{ flex: 1, justifyContent: "start", fontWeight: token.fontWeightStrong }}
                                onClick={() => selectEntry("")}>
                                Files
                            </Button>
                        </Tooltip>
                        <Tooltip title="新建文件">
                            <Button
                                type="text"
                                size="small"
                                icon={<PlusOutlined />}
                                aria-label="新建文件"
                                disabled={busy}
                                onClick={() => setNameEdit({ kind: "file", name: "" })}
                            />
                        </Tooltip>
                        <Tooltip title="新建文件夹">
                            <Button
                                type="text"
                                size="small"
                                icon={<FolderAddOutlined />}
                                aria-label="新建文件夹"
                                disabled={busy}
                                onClick={() => setNameEdit({ kind: "directory", name: "" })}
                            />
                        </Tooltip>
                    </>}
                    <Tooltip title="刷新文件" placement={sidebarOpen ? "top" : "right"}>
                        <Button type="text" size="small" icon={<ReloadOutlined />} aria-label="刷新文件" disabled={busy} onClick={refresh} />
                    </Tooltip>
                </Flex>
                {sidebarOpen && (
                    <Input.Search
                        type="search"
                        size="small"
                        allowClear
                        aria-label="搜索 Unpick 文件"
                        placeholder="搜索文件"
                        value={search}
                        onChange={event => {
                            setSearch(event.target.value);
                            setSearchExpandedKeys(undefined);
                        }}
                    />
                )}
                {sidebarOpen && nameEdit && (
                    <Space.Compact block size="small">
                        <Input
                            autoFocus
                            key={nameEdit.kind + (nameEdit.originalPath ?? "")}
                            aria-label={`${nameEdit.originalPath ? "重命名" : "新建"} Unpick ${nameLabel}名称`}
                            placeholder={nameEdit.kind === "directory" ? "文件夹名" : "文件名（.unpick）"}
                            value={nameEdit.name}
                            disabled={busy}
                            onChange={event => setNameEdit({ ...nameEdit, name: event.target.value })}
                            onPressEnter={submitName}
                        />
                        <Button icon={<CheckOutlined />} aria-label={`${nameEdit.originalPath ? "保存" : "创建"}${nameLabel}`} disabled={busy} onClick={submitName} />
                        <Button icon={<CloseOutlined />} aria-label="取消" disabled={busy} onClick={() => setNameEdit(undefined)} />
                    </Space.Compact>
                )}
                {sidebarOpen && (
                    <div style={{ overflow: "auto" }}>
                        {query && visibleFiles.length === 0 && <span role="status">没有匹配的文件</span>}
                        <Tree.DirectoryTree
                            aria-label="Unpick 文件"
                            style={{ minWidth: "max-content" }}
                            showLine
                            motion={0}
                            switcherIcon={({ expanded }) => (
                                <CaretDownFilled className={expanded ? "file-tree-switcher-icon" : "file-tree-switcher-icon file-tree-switcher-icon-collapsed"} />
                            )}
                            expandAction="doubleClick"
                            disabled={busy}
                            treeData={children.get("")}
                            expandedKeys={query ? searchExpandedKeys ?? visibleFolders : expandedKeys}
                            onExpand={query ? setSearchExpandedKeys : setExpandedKeys}
                            selectedKeys={selectedPath ? [selectedPath] : []}
                            onSelect={([key]) => {
                                if (typeof key === "string") selectEntry(key);
                            }}
                            styles={{ itemIcon: { position: "relative", flexShrink: 0 }, itemTitle: { flex: 1 } }}
                        />
                    </div>
                )}
            </Flex>
        </>
    );
}
