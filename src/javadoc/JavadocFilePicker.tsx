import { DownOutlined, FileAddOutlined, FolderOpenOutlined } from "@ant-design/icons";
import { Button, Dropdown, message, Tooltip, type MenuProps } from "antd";
import { useState } from "react";
import { createPortal } from "react-dom";
import { useObservable } from "../utils/UseObservable";
import { diffView, selectedMapping, selectedMinecraftVersion } from "../logic/State";
import { showAnnotaterShortcut } from "../logic/Settings";
import AnnotaterIcon from "../ui/annotater.svg?react";
import AnnotaterSadIcon from "../ui/annotater-sad.svg?react";
import { activateJavadocFile, activeJavadocFile, activeJavadocToken, deactivateJavadocFile } from "./Javadoc";
import { readAnnotaterDirectory } from "./AnnotaterProject";
import { flushJavadocDrafts } from "./JavadocAutosave";
import {
    createJavadocFile,
    readJavadocDirectory,
    readJavadocFile,
    type JavadocFormat,
    type JavadocSource,
} from "./JavadocStorage";

const filePickerSupported = "showOpenFilePicker" in window && "showSaveFilePicker" in window;
const directoryPickerSupported = "showDirectoryPicker" in window;
const pickerSupported = filePickerSupported || directoryPickerSupported;

const JavadocFilePicker = ({ annotaterShortcut = false, onOpen }: {
    annotaterShortcut?: boolean;
    onOpen?: () => void;
}) => {
    const selectedFile = useObservable(activeJavadocFile);
    const [loading, setLoading] = useState(false);
    const [hovered, setHovered] = useState(false);
    const [unsupportedAttempt, setUnsupportedAttempt] = useState(0);
    const [messageApi, contextHolder] = message.useMessage();

    const handleUnsupported = () => {
        setUnsupportedAttempt(attempt => attempt + 1);
        messageApi.error("此浏览器不支持直接访问文件系统。");
    };

    const items: MenuProps["items"] = [
        {
            key: "open",
            label: "打开映射文件…",
            icon: <FolderOpenOutlined />,
        },
        {
            key: "open-directory",
            label: "打开 Enigma 目录…",
            icon: <FolderOpenOutlined />,
        },
        { type: "divider" },
        {
            key: "tiny2",
            label: "新建 Tiny v2…",
            icon: <FileAddOutlined />,
        },
        {
            key: "enigma",
            label: "新建 Enigma…",
            icon: <FileAddOutlined />,
        },
    ];

    const openMappings = async (key: string) => {
        const supported = key === "annotater" || key === "open-directory"
            ? directoryPickerSupported
            : filePickerSupported;
        if (!supported) {
            handleUnsupported();
            return;
        }

        setLoading(true);

        try {
            activeJavadocToken.next(null);
            await flushJavadocDrafts();
            let source: JavadocSource;
            if (key === "open") {
                const [handle] = await window.showOpenFilePicker({
                    multiple: false,
                    types: [mappingFilePickerType],
                });
                source = await readJavadocFile(handle);
            } else if (key === "annotater") {
                const handle = await window.showDirectoryPicker({ id: "annotater", mode: "readwrite" });
                const project = await readAnnotaterDirectory(handle);
                source = project.source;
                diffView.next(false);
                // Annotater projects (Javadoc + Unpick) are written against the default (Mojang) names
                selectedMapping.next("default");
                selectedMinecraftVersion.next(project.version);
            } else if (key === "open-directory") {
                const handle = await window.showDirectoryPicker({ mode: "readwrite" });
                source = await readJavadocDirectory(handle);
            } else if (key === "tiny2" || key === "enigma") {
                const handle = await window.showSaveFilePicker(createPickerOptions(key));
                source = await createJavadocFile(handle, key);
            } else {
                throw new Error(`Unknown Javadoc action: ${key}`);
            }

            activateJavadocFile(source);
            if (key === "annotater") {
                showAnnotaterShortcut.value = true;
            }
            messageApi.success("已打开 Javadoc 映射。");
            if (key === "annotater" && source.kind === "directory" && !source.runtimeLibraries) {
                messageApi.warning("运行时 JAR 不可用，Unpick 已禁用。请运行 ./gradlew prepareMcSrc 后重新打开项目。");
            }
            onOpen?.();
        } catch (error) {
            if (!(error instanceof DOMException && error.name === "AbortError")) {
                console.error("Unable to open Javadoc mappings:", error);
                const detail = error instanceof Error ? ` ${error.message}` : "";
                messageApi.error(`无法打开 Javadoc 映射。${detail}`);
            }
        } finally {
            setLoading(false);
        }
    };

    const stopAnnotating = async () => {
        setLoading(true);

        try {
            await flushJavadocDrafts();
            deactivateJavadocFile();
        } catch (error) {
            console.error("Unable to exit Javadoc mode:", error);
            messageApi.error("无法保存 Javadoc 更改。请先解决保存错误，再退出 Javadoc 模式。");
        } finally {
            setLoading(false);
        }
    };

    if (annotaterShortcut) {
        const Icon = selectedFile && hovered ? AnnotaterSadIcon : AnnotaterIcon;

        return (
            <>
                {contextHolder}
                <Tooltip title={selectedFile
                    ? "为类添加 Javadoc 时，无法使用版本对比和版本选择。点击此处退出 Javadoc 编辑模式。"
                    : "打开 Annotater 目录…"}>
                    <Button
                        aria-label={selectedFile ? "注释中：退出 Javadoc 编辑模式" : "打开 Annotater 目录"}
                        aria-pressed={selectedFile !== null}
                        type={selectedFile ? "primary" : "default"}
                        disabled={loading}
                        loading={loading}
                        icon={<Icon width="18" height="18" aria-hidden="true" />}
                        onMouseEnter={() => setHovered(true)}
                        onMouseLeave={() => setHovered(false)}
                        onClick={() => selectedFile ? stopAnnotating() : openMappings("annotater")}
                    >
                        {selectedFile ? "注释中" : null}
                    </Button>
                </Tooltip>
            </>
        );
    }

    const button = (
        <Dropdown
            disabled={!pickerSupported || loading}
            menu={{ items, onClick: ({ key }) => openMappings(key) }}
            trigger={["click"]}
        >
            <Button
                data-testid="javadoc-mappings"
                disabled={loading}
                loading={loading}
                icon={<FolderOpenOutlined />}
                onClick={() => {
                    if (!pickerSupported) handleUnsupported();
                }}
            >
                {selectedFile?.handle.name ?? "Javadoc 映射"}
                <DownOutlined />
            </Button>
        </Dropdown>
    );

    return (
        <>
            {contextHolder}
            {pickerSupported ? button : (
                <Tooltip title="此浏览器不支持直接访问文件系统。">
                    <span>{button}</span>
                </Tooltip>
            )}
            <Tooltip title={directoryPickerSupported
                ? '打开包含 config.json（含 "mappings" 和 "version" 键）的目录。'
                : "此浏览器不支持直接访问文件系统。"}>
                <span>
                    <Button
                        data-testid="annotater-directory"
                        disabled={loading}
                        loading={loading}
                        icon={<AnnotaterIcon width="18" height="18" aria-hidden="true" />}
                        onClick={() => openMappings("annotater")}
                    >
                        打开 Annotater 目录…
                    </Button>
                </span>
            </Tooltip>
            {unsupportedAttempt >= 3 && createPortal(
                <div
                    key={unsupportedAttempt}
                    style={{
                        position: "fixed",
                        bottom: 8,
                        left: -48,
                        width: 44,
                        height: 47,
                        pointerEvents: "none",
                        zIndex: 2000,
                        animation: "javadoc-not-supported-slide 3s linear forwards",
                    }}
                    aria-hidden="true"
                    onAnimationEnd={() => setUnsupportedAttempt(0)}
                >
                    <style>{`
                        @keyframes javadoc-not-supported-slide {
                            to { transform: translateX(calc(100vw + 96px)); }
                        }
                        @keyframes javadoc-not-supported-offset {
                            50% { transform: translateY(-36px); }
                        }
                    `}</style>
                    <svg
                        viewBox="-1 -1 46 49"
                        width="44"
                        height="47"
                        style={{ animation: "javadoc-not-supported-offset 0.5s ease-in-out infinite" }}
                    >
                        <path
                            fill="white"
                            stroke="#535353"
                            strokeWidth="0.6"
                            strokeLinejoin="round"
                            fillRule="evenodd"
                            d="M2 17H4V21H6V23H8V25H12V23H14V21H17V19H20V17H22V4H24V2H40V4H42V13H32V15H38V17H30V21H34V25H32V23H30V30H28V33H26V35H24V43H26V45H22V39H20V37H18V39H16V41H14V43H16V45H12V37H10V35H8V33H6V31H4V29H2ZM26 5V7H28V5Z"
                        />
                    </svg>
                </div>,
                document.body,
            )}
        </>
    );
};

const mappingFilePickerType: FilePickerAcceptType = {
    description: "Javadoc 映射",
    accept: {
        "text/plain": [".tiny", ".mapping"],
    },
};

function createPickerOptions(format: JavadocFormat): SaveFilePickerOptions {
    const tiny = format === "tiny2";
    const extension = tiny ? ".tiny" : ".mapping";

    return {
        excludeAcceptAllOption: true,
        suggestedName: tiny ? "javadocs.tiny" : "javadocs.mapping",
        types: [{
            description: tiny ? "Tiny v2 映射" : "Enigma 映射",
            accept: { "text/plain": [extension] },
        }],
    };
}

export default JavadocFilePicker;
