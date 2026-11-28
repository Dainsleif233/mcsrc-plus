import { theme, Tooltip } from "antd";
import { useObservable } from "../utils/UseObservable";
import { vineflowerVersion } from "../logic/State";
import { DEFAULT_VERSION } from "../logic/vineflower/versions";

export const DecompilerVersionWarning = () => {
    const { token } = theme.useToken();
    const version = useObservable(vineflowerVersion);
    const isNonDefaultVersion = version !== DEFAULT_VERSION;

    if (!isNonDefaultVersion) return null;

    return (
        <Tooltip title={`此永久链接使用 Vineflower ${version} 创建。新打开的文件将使用最新支持的 Vineflower 版本（${DEFAULT_VERSION}）。`}>
            <div style={{
                marginLeft: "16px",
                padding: "3px 8px",
                backgroundColor: token.colorWarningBg,
                color: token.colorWarningText,
                borderRadius: "4px",
                fontSize: "11px",
                fontWeight: 500,
                border: `1px solid ${token.colorWarningBorder}`,
                whiteSpace: "nowrap",
                flexShrink: 0,
                cursor: "help"
            }}>
                注意：正在使用旧版反编译器（Vineflower {version}）
            </div>
        </Tooltip>
    );
};
