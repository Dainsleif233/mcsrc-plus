import { Dropdown, List, message, theme } from "antd";
import type { MenuProps } from "antd";
import { searchResults, type SearchResult } from "../logic/JarFile";
import { useObservable } from "../utils/UseObservable";
import { openCodeTab, openInheritanceViewTab } from "../logic/tabs";
import { referencesQuery } from "../logic/State";
import { dottedClassNameFromClassName, outerClassFilePath, toClassFilePath, toClassName, withoutClassExtension, type ClassName } from "../utils/Names";
import { requestTokenJump } from "./CodeExtensions";
import type { ReferenceKey } from "../workers/jar-index/types";
import { rememberSearchQuery } from "./SearchHistory";

type MemberType = "class" | "field" | "method";

interface SearchResultToken {
    type: MemberType;
    className: ClassName;
    name?: string;
    descriptor?: string;
}

function getSearchResultToken(item: SearchResult): SearchResultToken {
    if (item.type === "classes") {
        return { type: "class", className: toClassName(item.value) };
    }

    const [className, name, descriptor] = item.value.split(":");
    return {
        type: item.type === "methods" ? "method" : "field",
        className: toClassName(className),
        name,
        descriptor
    };
}

async function setClipboard(text: string) {
    await navigator.clipboard.writeText(text);
    message.success("已复制到剪贴板。");
}

function getMenuItems(token: SearchResultToken): MenuProps["items"] {
    const referenceKey: string = token.type === "class"
        ? token.className
        : `${token.className}:${token.name}:${token.descriptor}`;

    return [
        {
            key: "find-all-references",
            label: "查找所有引用",
            onClick: () => referencesQuery.next(referenceKey as ReferenceKey)
        },
        {
            key: "view-inheritance",
            label: "查看继承层级",
            onClick: () => openInheritanceViewTab(`hierarchy::${token.className}`)
        },
        { type: "divider" },
        {
            key: "copy-aw",
            label: "复制 Class Tweaker / Access Widener",
            onClick: () => {
                switch (token.type) {
                    case "class":
                        void setClipboard(`accessible class ${token.className}`);
                        break;
                    case "field":
                        void setClipboard(`accessible field ${token.className} ${token.name} ${token.descriptor}`);
                        break;
                    case "method":
                        void setClipboard(`accessible method ${token.className} ${token.name} ${token.descriptor}`);
                        break;
                }
            }
        },
        {
            key: "copy-at",
            label: "复制 Access Transformer",
            onClick: () => {
                switch (token.type) {
                    case "class":
                        void setClipboard(`public ${dottedClassNameFromClassName(token.className)}`);
                        break;
                    case "field":
                        void setClipboard(`public ${dottedClassNameFromClassName(token.className)} ${token.name}`);
                        break;
                    case "method":
                        void setClipboard(`public ${dottedClassNameFromClassName(token.className)} ${token.name}${token.descriptor}`);
                        break;
                }
            }
        },
        {
            key: "copy-mixin",
            label: "复制 Mixin 目标",
            onClick: () => {
                switch (token.type) {
                    case "class":
                        void setClipboard(`${token.className}`);
                        break;
                    case "field":
                        void setClipboard(`L${token.className};${token.name}:${token.descriptor}`);
                        break;
                    case "method":
                        void setClipboard(`L${token.className};${token.name}${token.descriptor}`);
                        break;
                }
            }
        },
        {
            key: "copy-unpick-target",
            label: "复制 Unpick 目标",
            onClick: () => {
                switch (token.type) {
                    case "class":
                        void setClipboard(`target_annotation ${dottedClassNameFromClassName(token.className)} ${token.name} ${token.descriptor}`);
                        break;
                    case "field":
                        void setClipboard(`target_field ${dottedClassNameFromClassName(token.className)} ${token.name} ${token.descriptor}`);
                        break;
                    case "method":
                        void setClipboard(`target_method ${dottedClassNameFromClassName(token.className)} ${token.name} ${token.descriptor}`);
                        break;
                }
            }
        },
        {
            key: "copy-unpick-scope",
            label: "复制 Unpick 作用域",
            disabled: token.type == "field",
            onClick: () => {
                switch (token.type) {
                    case "class":
                        void setClipboard(`@scope class ${dottedClassNameFromClassName(token.className)}`);
                        break;
                    case "field":
                        break;
                    case "method":
                        void setClipboard(`@scope method ${dottedClassNameFromClassName(token.className)} ${token.name} ${token.descriptor}`);
                        break;
                }
            }
        }
    ];
}

function getResultClassFilePath(item: SearchResult) {
    if (item.type === "classes") {
        return item.value;
    }

    return outerClassFilePath(toClassFilePath(toClassName(item.value.split(":")[0])));
}

function openSearchResult(item: SearchResult) {
    rememberSearchQuery();
    const classFilePath = getResultClassFilePath(item);

    if (item.type !== "classes") {
        const [owner, name, descriptor] = item.value.split(":");
        const targetType = item.type === "methods" ? "method" : "field";
        const target = targetType === "method" ? `${name}:${descriptor}` : name;
        requestTokenJump(classFilePath, targetType, target, toClassName(owner));
    }

    openCodeTab(classFilePath);
}

function formatSearchResult(item: SearchResult, mutedColor: string) {
    if (item.type === "classes") {
        const path = withoutClassExtension(item.value);
        const nameStart = path.lastIndexOf("/") + 1;

        return <>
            <span style={{ color: mutedColor }}>{path.slice(0, nameStart)}</span>
            {path.slice(path.lastIndexOf("/") + 1)}
        </>;
    }

    const [className, name, descriptor] = item.value.split(":");
    const owner = className.split("/").pop() || className;

    return item.type === "methods"
        ? <>
            <span style={{ color: mutedColor }}>{owner}.</span>
            {name}
            <span style={{ color: mutedColor }}>{descriptor}</span>
        </>
        : <>
            <span style={{ color: mutedColor }}>{owner}.</span>
            {name}
            <span style={{ color: mutedColor }}>: {descriptor}</span>
        </>;
}

const SearchResults = () => {
    const { token } = theme.useToken();
    const results = useObservable(searchResults);

    return (
        <List<SearchResult>
            size="small"
            dataSource={results}
            renderItem={(item) => (
                <Dropdown
                    menu={{ items: getMenuItems(getSearchResultToken(item)) }}
                    trigger={["contextMenu"]}
                >
                    <List.Item
                        onClick={() => openSearchResult(item)}
                        style={{
                            cursor: "pointer",
                            padding: "2px 8px",
                            fontSize: "12px",
                            transition: "background-color 0.2s"
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.1)'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                        {formatSearchResult(item, token.colorTextTertiary)}
                    </List.Item>
                </Dropdown>
            )}
        />
    );
};

export default SearchResults;
