import { Button, Checkbox, Divider, Flex, Input, Select, Space, Typography } from "antd";
import Header from "./Header";
import FileList from "./FileList";
import type { InputProps, InputRef } from "antd/es/input";
import { useObservable } from "../utils/UseObservable";
import { isSearching } from "../logic/JarFile";
import SearchResults from "./SearchResults";
import ReferenceResults from "./ReferenceResults";
import { formatReferenceQuery, methodReferenceKeys } from "../logic/FindAllReferences";
import { includeMethodHierarchy } from "../logic/Settings";
import { ArrowLeftOutlined, CaretDownOutlined } from "@ant-design/icons";
import { focusSearchEvent } from "../logic/Keybinds";
import { Fragment, useEffect, useRef, type JSX } from "react";
import { searchQuery, referencesQuery, searchType } from "../logic/State";
import { ClassIcon, FieldIcon, MethodIcon } from "./intellij-icons";
import { SEARCH_HISTORY_TARGET, rememberSearchQuery, setSearchHistoryForm } from "./SearchHistory";

const searchTypeLabels: Record<string, string> = {
    classes: "类",
    methods: "方法",
    fields: "字段",
};

const SideBar = () => {
    const currentReferenceQuery = useObservable(referencesQuery);
    const showReference = currentReferenceQuery !== "";
    const hierarchyKeys = useObservable(methodReferenceKeys) ?? [];
    const includeHierarchy = useObservable(includeMethodHierarchy.observable);
    const currentSearchType = useObservable(searchType);
    const focusSearch = useObservable(focusSearchEvent);
    const searchRef = useRef<InputRef>(null);

    useEffect(() => {
        if (focusSearch) {
            referencesQuery.next("");
            searchRef?.current?.focus();
        }
    }, [focusSearch]);

    useEffect(() => {
        if (focusSearch && !showReference) {
            searchRef?.current?.focus();
        }
    }, [focusSearch, showReference]);

    const onChange: InputProps['onChange'] = (e) => {
        searchQuery.next(e.target.value);
    };

    const makeIconizedLabel = (text: React.ReactNode, Icon: typeof ClassIcon) =>
        <Flex align="center" gap={4}>
            <Icon style={{ fontSize: 20 }} />
            {text}
        </Flex>;

    const searchTypeMenuItems: { value: string, label: JSX.Element; }[] = [
        { value: "classes", label: makeIconizedLabel(searchTypeLabels.classes, ClassIcon) },
        { value: "methods", label: makeIconizedLabel(searchTypeLabels.methods, MethodIcon) },
        { value: "fields", label: makeIconizedLabel(searchTypeLabels.fields, FieldIcon) }
    ];

    const onBackClick = () => {
        referencesQuery.next("");
    };

    return (
        <Flex vertical style={{ height: "100%", padding: "0 4px" }}>
            <Header />
            {currentReferenceQuery ? (
                <>
                    <Button onClick={onBackClick} icon={<ArrowLeftOutlined />} type="text" style={{ alignSelf: "start" }}>
                        返回
                    </Button>
                    <Flex vertical style={{ paddingInline: 8 }}>
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>引用目标</Typography.Text>
                        <Typography.Text strong ellipsis={{ tooltip: true }}>
                            {formatReferenceQuery(currentReferenceQuery)}
                        </Typography.Text>
                    </Flex>
                    {hierarchyKeys.length > 1 && <Checkbox
                        checked={includeHierarchy}
                        onChange={event => {
                            includeMethodHierarchy.value = event.target.checked;
                        }}
                        style={{ margin: "8px 8px 0" }}
                    >包含方法层级</Checkbox>}
                </>
            ) : (
                <form
                    ref={setSearchHistoryForm}
                    action="about:blank"
                    method="get"
                    target={SEARCH_HISTORY_TARGET}
                    autoComplete="on"
                    onSubmit={e => {
                        const input = e.currentTarget.querySelector("input[name]") as HTMLInputElement | null;
                        if (!input?.value.trim()) e.preventDefault();
                    }}
                >
                    <Space.Compact block>
                        <Input
                            ref={searchRef}
                            type="search"
                            defaultValue={searchQuery.value}
                            name={`mcsrc-search-${currentSearchType}`}
                            autoComplete="on"
                            placeholder={`搜索${searchTypeLabels[currentSearchType] ?? currentSearchType}`}
                            allowClear
                            onChange={onChange}
                            // The type select next to it is a second field, so the browser
                            // won't submit the form on Enter by itself.
                            onPressEnter={rememberSearchQuery}
                        />
                        <Select
                            aria-label="搜索类型"
                            title={`搜索类型：${searchTypeLabels[currentSearchType] ?? currentSearchType}`}
                            value={currentSearchType}
                            options={searchTypeMenuItems}
                            // use the label and not the suffix to have the icon
                            // be dimmed as well when the popup is open
                            labelRender={({ label }) =>
                                <Space.Compact block>
                                    {label}
                                    <CaretDownOutlined style={{ marginLeft: 4, color: "var(--ant-color-text)" }} />
                                </Space.Compact>
                            }
                            suffix={<></>}
                            styles={{ content: { marginRight: 0 } }}
                            onChange={value => searchType.next(value)}
                            popupMatchSelectWidth={112}
                            style={{ padding: "4px 7px", backgroundColor: "var(--ant-color-fill-alter)" }}
                        />
                    </Space.Compact>
                </form>
            )}
            <iframe name={SEARCH_HISTORY_TARGET} title="搜索历史" hidden />
            <Divider size="small" />
            <div style={{ flexGrow: 1, overflowY: "auto" }}>
                {currentReferenceQuery
                    ? <ReferenceResults key={currentReferenceQuery} query={currentReferenceQuery} />
                    : <FileListOrSearchResults />}
            </div>
        </Flex>
    );
};

const FileListOrSearchResults = () => {
    const showSearchResults = useObservable(isSearching);
    return showSearchResults ? <SearchResults /> : <FileList />;
};

export default SideBar;
