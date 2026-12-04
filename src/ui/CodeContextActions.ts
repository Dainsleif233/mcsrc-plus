import type { editor } from "monaco-editor";
import { findTokenAtPosition } from './CodeUtils';
import type { DecompileResult } from "../workers/decompile/types";
import { openInheritanceViewTab } from "../logic/tabs";
import { dottedClassNameFromClassName, dollarToDottedClassName, type ClassFilePath, type ClassName } from "../utils/Names";
import type { ReferenceKey } from "../workers/jar-index/types";
import { supportsPermalinking } from "../logic/Settings";
import { firstValueFrom } from "rxjs";
import { selectedMapping, selectedMinecraftVersion } from "../logic/State";
import { isMappingId } from "../logic/mappings/MappingSets";
import { symbolPermalink } from "../logic/Permalink";
import { parseMethodDescriptor } from "../utils/JavaDescriptors";

export const IS_DEFINITION_CONTEXT_KEY_NAME = "is_definition";
const IS_METHOD_CONTEXT_KEY_NAME = "is_method_symbol";
const IS_FIELD_CONTEXT_KEY_NAME = "is_field_symbol";

export function installSymbolContextKeys(
    codeEditor: editor.IStandaloneCodeEditor,
    decompileResultRef: { current: DecompileResult | undefined; },
    classListRef: { current: ClassFilePath[] | undefined; }
): () => void {
    const methodContext = codeEditor.createContextKey<boolean>(IS_METHOD_CONTEXT_KEY_NAME, false);
    const fieldContext = codeEditor.createContextKey<boolean>(IS_FIELD_CONTEXT_KEY_NAME, false);
    const update = () => {
        const token = findTokenAtPosition(codeEditor, decompileResultRef.current, classListRef.current);
        methodContext.set(token?.type === 'method');
        fieldContext.set(token?.type === 'field');
    };
    update();
    const cursor = codeEditor.onDidChangeCursorPosition(update);
    return () => {
        cursor.dispose();
        methodContext.reset();
        fieldContext.reset();
    };
}

async function setClipboard(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
}

export function createCopyPermalinkAction(
    messageApi: { error: (msg: string) => void; success: (msg: string) => void; }
) {
    return {
        id: 'copy_permalink',
        label: '复制永久链接',
        contextMenuGroupId: '9_cutcopypaste',
        run: async function (editor: editor.ICodeEditor, ...args: any[]): Promise<void> {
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

            await setClipboard(urlWithoutHash + "#L" + position.lineNumber);

            messageApi.success("已复制永久链接到剪贴板。");
        }
    };
}

export function createCopySymbolPermalinkAction(
    decompileResultRef: { current: DecompileResult | undefined; },
    classListRef: { current: ClassFilePath[] | undefined; },
    messageApi: { error: (msg: string) => void; success: (msg: string) => void; },
    type: 'method' | 'field'
) {
    const memberName = type === 'method' ? '方法' : '字段';
    return {
        id: `copy_${type}_permalink`,
        label: `复制${memberName}链接`,
        contextMenuGroupId: '9_cutcopypaste',
        precondition: type === 'method' ? IS_METHOD_CONTEXT_KEY_NAME : IS_FIELD_CONTEXT_KEY_NAME,
        run: async function (editor: editor.ICodeEditor): Promise<void> {
            if (!await firstValueFrom(supportsPermalinking)) {
                messageApi.error("当前环境不支持永久链接。");
                return;
            }

            const token = findTokenAtPosition(editor, decompileResultRef.current, classListRef.current);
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
            await setClipboard(link);
            messageApi.success(`已复制${memberName}链接到剪贴板。`);
        }
    };
}

export function createCopyAwAction(
    decompileResultRef: { current: DecompileResult | undefined; },
    classListRef: { current: ClassFilePath[] | undefined; },
    messageApi: { error: (msg: string) => void; success: (msg: string) => void; }
) {
    return {
        id: 'copy_aw',
        label: '复制 Class Tweaker / Access Widener',
        contextMenuGroupId: '9_cutcopypaste',
        precondition: IS_DEFINITION_CONTEXT_KEY_NAME,
        run: async function (editor: editor.ICodeEditor, ...args: any[]): Promise<void> {
            const token = findTokenAtPosition(editor, decompileResultRef.current, classListRef.current);
            if (!token) {
                messageApi.error("未找到用于 Class Tweaker 条目的符号。");
                return;
            }

            switch (token.type) {
                case "class":
                    await setClipboard(`accessible class ${token.className}`);
                    break;
                case "field":
                    await setClipboard(`accessible field ${token.className} ${token.name} ${token.descriptor}`);
                    break;
                case "method":
                    await setClipboard(`accessible method ${token.className} ${token.name} ${token.descriptor}`);
                    break;
                default:
                    messageApi.error("该符号不是类、字段或方法。");
                    return;
            }

            messageApi.success("已复制 Class Tweaker 条目到剪贴板。");
        }
    };
}

export function createCopyAtAction(
    decompileResultRef: { current: DecompileResult | undefined; },
    classListRef: { current: ClassFilePath[] | undefined; },
    messageApi: { error: (msg: string) => void; success: (msg: string) => void; }
) {
    return {
        id: 'copy_at',
        label: '复制 Access Transformer',
        contextMenuGroupId: '9_cutcopypaste',
        precondition: IS_DEFINITION_CONTEXT_KEY_NAME,
        run: async function (editor: editor.ICodeEditor, ...args: any[]): Promise<void> {
            const token = findTokenAtPosition(editor, decompileResultRef.current, classListRef.current);
            if (!token) {
                messageApi.error("未找到用于 Access Transformer 条目的符号。");
                return;
            }

            switch (token.type) {
                case "class":
                    await setClipboard(`public ${dottedClassNameFromClassName(token.className)}`);
                    break;
                case "field":
                    await setClipboard(`public ${dottedClassNameFromClassName(token.className)} ${token.name}`);
                    break;
                case "method":
                    await setClipboard(`public ${dottedClassNameFromClassName(token.className)} ${token.name}${token.descriptor}`);
                    break;
                default:
                    messageApi.error("该符号不是类、字段或方法。");
                    return;
            }

            messageApi.success("已复制 Access Transformer 条目到剪贴板。");
        }
    };
}

export function createCopyMixinAction(
    decompileResultRef: { current: DecompileResult | undefined; },
    classListRef: { current: ClassFilePath[] | undefined; },
    messageApi: { error: (msg: string) => void; success: (msg: string) => void; }
) {
    return {
        id: 'copy_mixin',
        label: '复制 Mixin 目标',
        contextMenuGroupId: '9_cutcopypaste',
        precondition: IS_DEFINITION_CONTEXT_KEY_NAME,
        run: async function (editor: editor.ICodeEditor, ...args: any[]): Promise<void> {
            const token = findTokenAtPosition(editor, decompileResultRef.current, classListRef.current);
            if (!token) {
                messageApi.error("未找到用于 Mixin 目标的符号。");
                return;
            }

            switch (token.type) {
                case "class":
                    await setClipboard(`${token.className}`);
                    break;
                case "field":
                    await setClipboard(`L${token.className};${token.name}:${token.descriptor}`);
                    break;
                case "method":
                    await setClipboard(`L${token.className};${token.name}${token.descriptor}`);
                    break;
                default:
                    messageApi.error("该符号不是类、字段或方法。");
                    return;
            }

            messageApi.success("已复制 Mixin 目标到剪贴板。");
        }
    };
}

export function createCopyQualifiedNameAction(
    decompileResultRef: { current: DecompileResult | undefined; },
    classListRef: { current: ClassFilePath[] | undefined; },
    messageApi: { error: (msg: string) => void; success: (msg: string) => void; }
) {
    return {
        id: 'copy_qualified_name',
        label: '复制全限定名',
        contextMenuGroupId: '9_cutcopypaste',
        precondition: IS_DEFINITION_CONTEXT_KEY_NAME,
        run: async function (editor: editor.ICodeEditor, ...args: any[]): Promise<void> {
            const token = findTokenAtPosition(editor, decompileResultRef.current, classListRef.current);
            if (!token) {
                messageApi.error("未找到用于全限定名的符号。");
                return;
            }

            switch (token.type) {
                case "class":
                    await setClipboard(`${dollarToDottedClassName(dottedClassNameFromClassName(token.className))}`);
                    break;
                case "field":
                    await setClipboard(`${dollarToDottedClassName(dottedClassNameFromClassName(token.className))}.${token.name}`);
                    break;
                case "method":
                    await setClipboard(`${dollarToDottedClassName(dottedClassNameFromClassName(token.className))}.${token.name}`);
                    break;
                default:
                    messageApi.error("该符号不是类、字段或方法。");
                    return;
            }

            messageApi.success("已复制全限定名到剪贴板。");
        }
    };
}

export function createCopyUnpickTargetAction(
    decompileResultRef: { current: DecompileResult | undefined; },
    classListRef: { current: ClassFilePath[] | undefined; },
    messageApi: { error: (msg: string) => void; success: (msg: string) => void; }
) {
    return {
        id: 'copy_unpick_target',
        label: '复制 Unpick 目标',
        contextMenuGroupId: '9_cutcopypaste',
        precondition: IS_DEFINITION_CONTEXT_KEY_NAME,
        run: async function (editor: editor.ICodeEditor, ...args: any[]): Promise<void> {
            const token = findTokenAtPosition(editor, decompileResultRef.current, classListRef.current);
            if (!token) {
                messageApi.error("未找到用于 Unpick 目标的符号。");
                return;
            }

            switch (token.type) {
                case "class":
                    await setClipboard(`target_annotation ${dottedClassNameFromClassName(token.className)}`);
                    break;
                case "field":
                    await setClipboard(`target_field ${dottedClassNameFromClassName(token.className)} ${token.name} ${token.descriptor}`);
                    break;
                case "method":
                    await setClipboard(`target_method ${dottedClassNameFromClassName(token.className)} ${token.name} ${token.descriptor}`);
                    break;
                default:
                    messageApi.error("该符号不是类、字段或方法。");
                    return;
            }

            messageApi.success("已复制 Unpick 目标到剪贴板。");
        }
    };
}

export function createCopyUnpickScopeAction(
    decompileResultRef: { current: DecompileResult | undefined; },
    classListRef: { current: ClassFilePath[] | undefined; },
    messageApi: { error: (msg: string) => void; success: (msg: string) => void; }
) {
    return {
        id: 'copy_unpick_scope',
        label: '复制 Unpick 作用域',
        contextMenuGroupId: '9_cutcopypaste',
        precondition: IS_DEFINITION_CONTEXT_KEY_NAME,
        run: async function (editor: editor.ICodeEditor, ...args: any[]): Promise<void> {
            const token = findTokenAtPosition(editor, decompileResultRef.current, classListRef.current);
            if (!token) {
                messageApi.error("未找到用于 Unpick 作用域的符号。");
                return;
            }

            switch (token.type) {
                case "class":
                    await setClipboard(`@scope class ${dottedClassNameFromClassName(token.className)}`);
                    break;
                case "method":
                    await setClipboard(`@scope method ${dottedClassNameFromClassName(token.className)} ${token.name} ${token.descriptor}`);
                    break;
                default:
                    messageApi.error("该符号不是类或方法。");
                    return;
            }

            messageApi.success("已复制 Unpick 作用域到剪贴板。");
        }
    };
}

export function createFindAllReferencesAction(
    decompileResultRef: { current: DecompileResult | undefined; },
    classListRef: { current: ClassFilePath[] | undefined; },
    messageApi: { error: (msg: string) => void; },
    referenceQueryNext: (value: ReferenceKey) => void
) {
    return {
        id: 'find_all_references',
        label: '查找所有引用',
        contextMenuGroupId: 'navigation',
        contextMenuOrder: 1,
        precondition: IS_DEFINITION_CONTEXT_KEY_NAME,
        run: async function (editor: editor.ICodeEditor, ...args: any[]): Promise<void> {
            const token = findTokenAtPosition(editor, decompileResultRef.current, classListRef.current);
            if (!token) {
                messageApi.error("未找到用于查找引用的符号。");
                return;
            }

            switch (token.type) {
                case "class":
                    referenceQueryNext(token.className);
                    break;
                case "field":
                    referenceQueryNext(`${token.className}:${token.name}:${token.descriptor}`);
                    break;
                case "method":
                    referenceQueryNext(`${token.className}:${token.name}:${token.descriptor}`);
                    break;
                default:
                    messageApi.error("该符号不是类、字段或方法。");
                    return;
            }
        }
    };
}

export function createViewInheritanceAction(
    decompileResultRef: { current: DecompileResult | undefined; },
    classListRef: { current: ClassFilePath[] | undefined; },
    messageApi: { error: (msg: string) => void; },
    selectedInheritanceClassNameNext: (value: ClassName) => void
) {
    return {
        id: 'view_inheritance',
        label: '查看继承层级',
        contextMenuGroupId: 'navigation',
        contextMenuOrder: 2,
        run: async function (editor: editor.ICodeEditor, ...args: any[]): Promise<void> {
            if (!decompileResultRef.current) {
                messageApi.error("没有可用于继承视图的反编译结果。");
                return;
            }

            let className: ClassName;

            const token = findTokenAtPosition(editor, decompileResultRef.current, classListRef.current);
            if (token && token.declaration && token.type === 'class') {
                className = token.className;
            } else {
                className = decompileResultRef.current.className;
            }

            console.log(`Viewing inheritance for ${className}`);
            openInheritanceViewTab(`hierarchy::${className}`);
        }
    };
}
