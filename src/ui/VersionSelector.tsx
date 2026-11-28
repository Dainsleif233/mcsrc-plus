import { Button, Divider, Empty, Flex, Input, Popover, Tooltip } from "antd";
import type { ButtonProps } from "antd";
import { DownOutlined, EyeInvisibleOutlined, EyeOutlined, SearchOutlined, StarFilled, StarOutlined } from "@ant-design/icons";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import type { BehaviorSubject, Observable } from "rxjs";
import { minecraftVersions, type VersionListEntry } from "../logic/MinecraftApi";
import { selectedMinecraftVersion, type MappingRequest } from "../logic/State";
import MappingSelector from "./MappingSelector";
import { useObservable } from "../utils/UseObservable";
import { favoriteMinecraftVersions, showSnapshotVersions } from "../logic/Settings";

const EMPTY_FAVORITE_VERSIONS: string[] = [];

interface VersionSelectorProps {
    selectedVersion?: BehaviorSubject<string | null>;
    /** When set, a mapping set dropdown is shown below the version button. */
    selectedMapping?: BehaviorSubject<MappingRequest>;
    /** The mapping request reset to the preferred mapping when a new version is picked (defaults to selectedMapping). */
    mappingToReset?: BehaviorSubject<MappingRequest>;
    versions?: Observable<VersionListEntry[]>;
    placeholder?: string;
    ariaLabel?: string;
    minWidth?: number;
    size?: ButtonProps["size"];
    disabled?: boolean;
}

function VersionSelector({
    selectedVersion = selectedMinecraftVersion,
    selectedMapping,
    mappingToReset = selectedMapping,
    versions: versionsSource = minecraftVersions,
    placeholder,
    ariaLabel,
    minWidth = 128,
    size,
    disabled = false,
}: VersionSelectorProps) {
    const versions = useObservable(versionsSource);
    const currentVersion = useObservable(selectedVersion);
    const favoriteVersions = useObservable(favoriteMinecraftVersions.observable) ?? EMPTY_FAVORITE_VERSIONS;
    const showSnapshots = useObservable(showSnapshotVersions.observable) ?? true;
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const listRef = useRef<HTMLDivElement>(null);

    // Bring the current version into view whenever the list opens
    useEffect(() => {
        if (!open) return;
        const frame = requestAnimationFrame(() => {
            const list = listRef.current;
            const row = list?.querySelector<HTMLElement>('[role="option"][aria-selected="true"]');
            if (!list || !row) return;
            list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
        });
        return () => cancelAnimationFrame(frame);
    }, [open]);

    const favoriteSet = useMemo(() => new Set(favoriteVersions), [favoriteVersions]);
    const filteredVersions = useMemo(() => {
        const normalizedQuery = query.trim().toLowerCase();
        const visibleVersions = versions
            ?.filter(v => showSnapshots || v.type === "release" || favoriteSet.has(v.id))
            .filter(v => v.id.toLowerCase().includes(normalizedQuery)) ?? [];

        return [...visibleVersions].sort((a, b) => {
            const favoriteSort = Number(favoriteSet.has(b.id)) - Number(favoriteSet.has(a.id));
            return favoriteSort || versions!.indexOf(a) - versions!.indexOf(b);
        });
    }, [favoriteSet, query, showSnapshots, versions]);
    const dividerIndex = filteredVersions.findIndex(version => !favoriteSet.has(version.id));
    const showFavoritesDivider = dividerIndex > 0;

    let selectedVersionId: string | null | undefined = currentVersion;
    if (selectedVersionId == null && placeholder === undefined) {
        selectedVersionId = versions?.[0]?.id;
    }

    const toggleFavorite = (version: string) => {
        favoriteMinecraftVersions.value = favoriteVersions.includes(version)
            ? favoriteVersions.filter(v => v !== version)
            : [...favoriteVersions, version];
    };

    const selectVersion = (version: string) => {
        console.log(`Selected Minecraft version: ${version}`);
        if (mappingToReset && version !== selectedVersion.value) {
            // Use the preferred mapping set for the new version (or its default when unavailable)
            mappingToReset.next(null);
        }
        selectedVersion.next(version);
        setOpen(false);
    };

    const content = (
        <Flex vertical gap={8} style={{ width: "min(320px, calc(100vw - 32px))" }}>
            <Flex gap={6}>
                <Input
                    allowClear
                    aria-label="搜索 Minecraft 版本"
                    placeholder="搜索版本"
                    prefix={<SearchOutlined />}
                    value={query}
                    onChange={event => setQuery(event.target.value)}
                />
                <Tooltip title={showSnapshots ? "隐藏快照" : "显示快照"}>
                    <Button
                        aria-label={showSnapshots ? "隐藏快照" : "显示快照"}
                        aria-pressed={showSnapshots}
                        icon={showSnapshots ? <EyeOutlined /> : <EyeInvisibleOutlined />}
                        onClick={() => {
                            showSnapshotVersions.value = !showSnapshotVersions.value;
                        }}
                    />
                </Tooltip>
            </Flex>
            <div ref={listRef} className="version-popover-list" role="listbox" aria-label="Minecraft 版本">
                {filteredVersions.length > 0 ? filteredVersions.map((version, index) => {
                    const favorite = favoriteSet.has(version.id);
                    const selected = version.id === selectedVersionId;

                    return (
                        <Fragment key={version.id}>
                            {showFavoritesDivider && index === dividerIndex && <Divider style={{ margin: "6px 4px" }} />}
                            <Flex
                                align="center"
                                className={`version-popover-row${selected ? " version-popover-row-selected" : ""}`}
                                gap={8}
                                role="option"
                                aria-selected={selected}
                                onClick={() => selectVersion(version.id)}
                            >
                                <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {version.id}
                                </span>
                                <Tooltip title={favorite ? "取消收藏" : "收藏版本"}>
                                    <Button
                                        aria-label={favorite ? `取消收藏 ${version.id}` : `收藏 ${version.id}`}
                                        icon={favorite ? <StarFilled /> : <StarOutlined />}
                                        shape="circle"
                                        size="small"
                                        style={favorite ? { color: "var(--ant-color-warning)" } : undefined}
                                        type="text"
                                        onClick={event => {
                                            event.stopPropagation();
                                            toggleFavorite(version.id);
                                        }}
                                    />
                                </Tooltip>
                            </Flex>
                        </Fragment>
                    );
                }) : (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="未找到版本" />
                )}
            </div>
        </Flex>
    );

    const versionButton = (
        <Popover
            align={{ offset: [12, 0] }}
            arrow={false}
            content={content}
            open={disabled ? false : open}
            placement="bottom"
            trigger="click"
            onOpenChange={nextOpen => {
                if (!disabled) setOpen(nextOpen);
            }}
        >
            <Button disabled={disabled} aria-label={ariaLabel} size={size} style={selectedMapping ? { width: "100%", justifyContent: "space-between" } : { minWidth, justifyContent: "space-between" }}>
                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{selectedVersionId ?? placeholder}</span>
                <DownOutlined />
            </Button>
        </Popover>
    );

    if (!selectedMapping) {
        return versionButton;
    }

    return (
        // Equal-width columns that don't move when the selected labels load
        <Flex vertical gap={4} style={{ flex: "1 1 0", minWidth: 0 }}>
            {versionButton}
            <MappingSelector
                selectedVersion={selectedVersion}
                selectedMapping={selectedMapping}
                versions={versionsSource}
                size={size}
                disabled={disabled}
                block
            />
        </Flex>
    );
}

export default VersionSelector;
