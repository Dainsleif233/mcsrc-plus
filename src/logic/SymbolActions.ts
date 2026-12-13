import { referencesQuery } from "./State";
import { openInheritanceViewTab } from "./tabs";
import { dollarToDottedClassName, dottedClassNameFromClassName, type ClassName } from "../utils/Names";

export type JavaSymbol =
    | { type: "class"; className: ClassName }
    | { type: "field" | "method"; className: ClassName; name: string; descriptor: string };

export const findReferences = {
    id: "find_all_references",
    label: "查找所有引用",
    run(symbol: JavaSymbol) {
        referencesQuery.next(symbol.type === "class" ? symbol.className : `${symbol.className}:${symbol.name}:${symbol.descriptor}`);
    }
};

export const viewInheritance = {
    id: "view_inheritance",
    label: "查看继承层级",
    run(className: ClassName) {
        openInheritanceViewTab(`hierarchy::${className}`);
    }
};

const joinsWithoutSpace = (label: string) => /^[\u4e00-\u9fff]/.test(label);

/** “复制全限定名” / “复制 Access Transformer” */
export function copyLabel(label: string): string {
    return `复制${joinsWithoutSpace(label) ? "" : " "}${label}`;
}

/** “已复制全限定名到剪贴板。” / “已复制 Access Transformer 到剪贴板。” */
export function copiedMessage(label: string): string {
    return joinsWithoutSpace(label) ? `已复制${label}到剪贴板。` : `已复制 ${label} 到剪贴板。`;
}

interface CopyAction {
    id: string;
    label: string;
    types?: JavaSymbol["type"][];
    format: (symbol: JavaSymbol) => string;
}

export const copyActions: CopyAction[] = [
    {
        id: "copy_aw",
        label: "Class Tweaker / Access Widener",
        format(symbol) {
            if (symbol.type === "class") return `accessible class ${symbol.className}`;
            return `accessible ${symbol.type} ${symbol.className} ${symbol.name} ${symbol.descriptor}`;
        }
    },
    {
        id: "copy_at",
        label: "Access Transformer",
        format(symbol) {
            const owner = dottedClassNameFromClassName(symbol.className);
            if (symbol.type === "class") return `public ${owner}`;
            if (symbol.type === "field") return `public ${owner} ${symbol.name}`;
            return `public ${owner} ${symbol.name}${symbol.descriptor}`;
        }
    },
    {
        id: "copy_mixin",
        label: "Mixin 目标",
        format(symbol) {
            if (symbol.type === "class") return symbol.className;
            const separator = symbol.type === "field" ? ":" : "";
            return `L${symbol.className};${symbol.name}${separator}${symbol.descriptor}`;
        }
    },
    {
        id: "copy_qualified_name",
        label: "全限定名",
        format(symbol) {
            const owner = dollarToDottedClassName(dottedClassNameFromClassName(symbol.className));
            return symbol.type === "class" ? owner : `${owner}.${symbol.name}`;
        }
    },
    {
        id: "copy_unpick_target",
        label: "Unpick 目标",
        format(symbol) {
            const owner = dottedClassNameFromClassName(symbol.className);
            if (symbol.type === "class") return `target_annotation ${owner}`;
            return `target_${symbol.type} ${owner} ${symbol.name} ${symbol.descriptor}`;
        }
    },
    {
        id: "copy_unpick_scope",
        label: "Unpick 作用域",
        types: ["class", "method"],
        format(symbol) {
            const owner = dottedClassNameFromClassName(symbol.className);
            if (symbol.type === "class") return `@scope class ${owner}`;
            return `@scope method ${owner} ${symbol.name} ${symbol.descriptor}`;
        }
    }
];
