import type { editor } from "monaco-editor";
import { findTokenAtPosition } from "./CodeUtils";
import type { DecompileResult } from "../workers/decompile/types";
import type { ClassFilePath } from "../utils/Names";
import { copiedMessage, copyActions, copyLabel, findReferences, viewInheritance, type JavaSymbol } from "../logic/SymbolActions";
import { supportsPermalinking } from "../logic/Settings";
import { firstValueFrom } from "rxjs";
import { mobileDrawerOpen, selectedMapping, selectedMinecraftVersion } from "../logic/State";
import { isMappingId } from "../logic/mappings/MappingSets";
import { symbolPermalink } from "../logic/Permalink";
import { parseMethodDescriptor } from "../utils/JavaDescriptors";

type MessageApi = { error: (msg: string) => void; success: (msg: string) => void };
const symbolType = "mcsrcSymbolType";

export function installCodeActions(
    codeEditor: editor.IStandaloneCodeEditor,
    result: DecompileResult | undefined,
    classes: ReadonlySet<ClassFilePath> | undefined,
    messageApi: MessageApi
) {
    const context = codeEditor.createContextKey<string>(symbolType, "");
    const getToken = () => classes && findTokenAtPosition(codeEditor, result, codeEditor.getPosition(), classes);

    function getSymbol(): JavaSymbol | undefined {
        const token = getToken();
        if (token?.type === "class") return { type: "class", className: token.className };
        if (token?.type === "method" || token?.type === "field") return token;
    }

    function updateContext() {
        context.set(getSymbol()?.type ?? "");
    }

    updateContext();
    const cursor = codeEditor.onDidChangeCursorPosition(updateContext);
    const actions: editor.IActionDescriptor[] = [
        createCopyPermalinkAction(messageApi),
        createCopySymbolPermalinkAction(getSymbol, messageApi, "method"),
        createCopySymbolPermalinkAction(getSymbol, messageApi, "field"),
        ...copyActions.map(action => ({
            id: action.id,
            label: copyLabel(action.label),
            contextMenuGroupId: "9_cutcopypaste",
            precondition: action.types?.map(type => `${symbolType} == ${type}`).join(" || ") ?? symbolType,
            async run() {
                const symbol = getSymbol();
                if (!symbol) return;
                await navigator.clipboard.writeText(action.format(symbol));
                messageApi.success(copiedMessage(action.label));
            }
        })),
        {
            ...findReferences,
            contextMenuGroupId: "navigation",
            contextMenuOrder: 1,
            precondition: symbolType,
            run() {
                const symbol = getSymbol();
                if (!symbol) return;
                mobileDrawerOpen.next(true);
                findReferences.run(symbol);
            }
        },
        {
            ...viewInheritance,
            contextMenuGroupId: "navigation",
            contextMenuOrder: 2,
            run() {
                const token = getToken();
                const className = token?.type === "class" && token.declaration
                    ? token.className
                    : result?.className;
                if (className) viewInheritance.run(className);
            }
        }
    ];

    const registrations = actions.map(action => codeEditor.addAction(action));
    return () => {
        cursor.dispose();
        context.reset();
        for (const registration of registrations) {
            registration.dispose();
        }
    };
}

export function createCopyPermalinkAction(messageApi: MessageApi, side: "left" | "right" = "left"): editor.IActionDescriptor {
    return {
        id: 'copy_permalink',
        label: '复制永久链接',
        contextMenuGroupId: '9_cutcopypaste',
        async run(editor) {
            const position = editor.getPosition();
            if (!position) {
                messageApi.error("无法获取光标位置。");
                return;
            }

            if (!await firstValueFrom(supportsPermalinking)) {
                messageApi.error("当前环境不支持永久链接。");
                return;
            }

            const urlWithoutHash = window.location.origin + window.location.pathname + window.location.search;

            const prefix = side === "right" ? "#R" : "#L";
            await navigator.clipboard.writeText(urlWithoutHash + prefix + position.lineNumber);

            messageApi.success("已复制永久链接到剪贴板。");
        }
    };
}

function createCopySymbolPermalinkAction(
    getSymbol: () => JavaSymbol | undefined,
    messageApi: MessageApi,
    type: 'method' | 'field'
): editor.IActionDescriptor {
    const memberName = type === 'method' ? '方法' : '字段';
    return {
        id: `copy_${type}_permalink`,
        label: `复制${memberName}链接`,
        contextMenuGroupId: '9_cutcopypaste',
        precondition: `${symbolType} == ${type}`,
        async run() {
            if (!await firstValueFrom(supportsPermalinking)) {
                messageApi.error("当前环境不支持永久链接。");
                return;
            }

            const token = getSymbol();
            if (!token || token.type !== type) {
                messageApi.error(`请将光标放在${memberName}上。`);
                return;
            }

            const version = selectedMinecraftVersion.value;
            if (!version) {
                messageApi.error("复制符号链接前请先选择 Minecraft 版本。");
                return;
            }

            const symbol = token.type === 'method'
                ? { type: 'method' as const, name: token.name, parameterTypes: parseMethodDescriptor(token.descriptor).parameterTypes }
                : { type: 'field' as const, name: token.name };
            const link = window.location.origin + symbolPermalink(version, token.className, symbol, isMappingId(selectedMapping.value) ? selectedMapping.value : null);
            await navigator.clipboard.writeText(link);
            messageApi.success(`已复制${memberName}链接到剪贴板。`);
        }
    };
}
