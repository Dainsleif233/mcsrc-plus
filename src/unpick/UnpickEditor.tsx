import { Editor } from "@monaco-editor/react";
import { CheckOutlined, CloseOutlined, DeleteOutlined, FileTextOutlined, MenuFoldOutlined, MenuUnfoldOutlined, PlusOutlined, ReloadOutlined } from "@ant-design/icons";
import { Alert, Badge, Button, ConfigProvider, Divider, Empty, Flex, Input, Menu, Popconfirm, Space, Tooltip, Typography, theme } from "antd";
import * as monacoEditor from "monaco-editor";
import { useState } from "react";
import { isDarkMode } from "../logic/Browser";
import { useObservable } from "../utils/UseObservable";
import type { JavadocDirectorySource } from "../javadoc/JavadocStorage";
import { registerUnpickLanguage, UNPICK_LANGUAGE } from "./UnpickLanguage";
import { useUnpickEditor } from "./useUnpickEditor";

registerUnpickLanguage(monacoEditor);

const UnpickEditor = ({ source, directory }: {
    source: JavadocDirectorySource;
    directory: FileSystemDirectoryHandle;
}) => {
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const darkMode = useObservable(isDarkMode);
    const { token } = theme.useToken();
    const {
        busy,
        error,
        saveError,
        validationMessage,
        files,
        selected,
        newName,
        setNewName,
        setModel,
        selectFile,
        refresh,
        discardDrafts,
        saveEdit,
        createFile,
        deleteFile,
    } = useUnpickEditor(source, directory);

    return (
        <Flex
            role="region"
            aria-label="Unpick 定义"
            gap="small"
            style={{ height: "100%", boxSizing: "border-box", padding: 8 }}
        >
            <Flex vertical gap={4} style={{ width: sidebarOpen ? "min(220px, 45%)" : 24, flexShrink: 0, overflow: "auto" }}>
                <Flex align="center" vertical={!sidebarOpen} gap={sidebarOpen ? 0 : 4}>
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
                        <Typography.Text strong style={{ flex: 1 }}>文件</Typography.Text>
                        <Tooltip title={newName === undefined ? "新建文件" : "取消新建文件"}>
                            <Button
                                type="text"
                                size="small"
                                icon={newName === undefined ? <PlusOutlined /> : <CloseOutlined />}
                                aria-label={newName === undefined ? "新建文件" : "取消新建文件"}
                                disabled={busy}
                                onClick={() => setNewName(name => name === undefined ? "" : undefined)}
                            />
                        </Tooltip>
                    </>}
                    <Tooltip title="刷新文件" placement={sidebarOpen ? "top" : "right"}>
                        <Button type="text" size="small" icon={<ReloadOutlined />} aria-label="刷新文件" disabled={busy} onClick={refresh} />
                    </Tooltip>
                    {sidebarOpen && (
                        <Popconfirm title={`删除 ${selected?.path}？`} okText="删除" onConfirm={() => selected && deleteFile(selected.path)}>
                            <Button type="text" size="small" icon={<DeleteOutlined />} aria-label="删除文件" disabled={!selected || busy} />
                        </Popconfirm>
                    )}
                </Flex>
                {sidebarOpen && newName !== undefined && (
                    <Space.Compact block size="small">
                        <Input
                            autoFocus
                            aria-label="新 Unpick 文件名"
                            placeholder="文件名（.unpick）"
                            value={newName}
                            disabled={busy}
                            onChange={event => setNewName(event.target.value)}
                            onPressEnter={createFile}
                        />
                        <Button icon={<CheckOutlined />} aria-label="创建文件" disabled={busy} onClick={createFile} />
                    </Space.Compact>
                )}
                {sidebarOpen && (
                    <ConfigProvider theme={{
                        components: { Menu: { itemSelectedColor: token.colorTextLightSolid, itemSelectedBg: token.colorPrimary } },
                    }}>
                        <Menu
                            aria-label="Unpick 文件"
                            mode="inline"
                            inlineIndent={6}
                            style={{ border: 0, overflowY: "auto" }}
                            styles={{ item: { height: 28, lineHeight: "28px", margin: 0, width: "100%" } }}
                            selectedKeys={selected ? [selected.path] : []}
                            onSelect={({ key }) => selectFile(key)}
                            items={files.map(file => ({
                                key: file.path,
                                title: file.path,
                                icon: <FileTextOutlined aria-hidden="true" />,
                                danger: file.invalid,
                                label: file.path,
                                "aria-label": file.path,
                                extra: file.unsaved && (
                                    <Tooltip title="有未保存的更改" placement="right">
                                        <Badge status="warning" role="status" aria-label="有未保存的更改" />
                                    </Tooltip>
                                ),
                            }))}
                        />
                    </ConfigProvider>
                )}
            </Flex>
            <Divider type="vertical" style={{ height: "auto", alignSelf: "stretch", margin: 0 }} />
            <Flex vertical gap={4} style={{ flex: 1, minWidth: 0 }}>
                {selected ? (
                    <div style={{ flex: 1, minHeight: 80 }}>
                        <Editor
                            key={selected.path}
                            language={UNPICK_LANGUAGE}
                            value={selected.content}
                            theme={darkMode ? "vs-dark" : "vs"}
                            onMount={editor => setModel(editor.getModel())}
                            onChange={value => saveEdit(selected.path, value ?? "")}
                            options={{
                                ariaLabel: "Unpick 定义",
                                readOnly: busy,
                                autoIndent: "none",
                                minimap: { enabled: false },
                                scrollBeyondLastLine: false,
                                fixedOverflowWidgets: true,
                                wordBasedSuggestions: "off",
                            }}
                        />
                    </div>
                ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={busy ? "正在读取定义…" : "没有 Unpick 文件"} />}
                {error && <Alert type="error" title={error} />}
                {saveError && (
                    <Alert type="error" title={saveError} action={
                        <Popconfirm title="放弃未保存的 Unpick 编辑？" onConfirm={discardDrafts}>
                            <Button size="small" disabled={busy}>放弃草稿</Button>
                        </Popconfirm>
                    } />
                )}
                {validationMessage && <Alert type="error" title={validationMessage} />}
            </Flex>
        </Flex>
    );
};

export default UnpickEditor;
