import { formatDescriptor } from "../utils/JavaDescriptors";
import { editor, type IMarkdownString, type IPosition, Range } from "monaco-editor";
import { type Token } from '../logic/Tokens';
import { findTokenAtPosition } from './CodeUtils';
import type { DecompileResult } from "../workers/decompile/types";
import { dottedClassNameFromClassName, type ClassFilePath } from "../utils/Names";

interface IntegerLiteral {
    value: number;
    originalText: string;
    isNegative: boolean;
}

function parseIntegerLiteral(text: string): IntegerLiteral | null {
    // Remove underscores (Java 7+ numeric literal feature)
    const cleanText = text.replace(/_/g, '');

    // Check for negative prefix
    const isNegative = cleanText.startsWith('-');
    const absText = isNegative ? cleanText.slice(1) : cleanText;

    let value: number;

    // Hex: 0x or 0X
    if (/^0[xX][0-9a-fA-F]+[lL]?$/.test(absText)) {
        const hexPart = absText.slice(2).replace(/[lL]$/, '');
        value = parseInt(hexPart, 16);
    }
    // Binary: 0b or 0B
    else if (/^0[bB][01]+[lL]?$/.test(absText)) {
        const binPart = absText.slice(2).replace(/[lL]$/, '');
        value = parseInt(binPart, 2);
    }
    // Octal: 0 followed by digits
    else if (/^0[0-7]+[lL]?$/.test(absText)) {
        const octPart = absText.replace(/[lL]$/, '');
        value = parseInt(octPart, 8);
    }
    // Decimal
    else if (/^\d+[lL]?$/.test(absText)) {
        const decPart = absText.replace(/[lL]$/, '');
        value = parseInt(decPart, 10);
    }
    else {
        return null;
    }

    if (isNaN(value)) {
        return null;
    }

    // Apply negative sign
    if (isNegative) {
        value = -value;
    }

    return { value, originalText: text, isNegative };
}

function intToRGBA(value: number): { r: number; g: number; b: number; a: number; } {
    // Interpret as ARGB (common in Java/Android)
    const a = (value >>> 24) & 0xFF;
    const r = (value >>> 16) & 0xFF;
    const g = (value >>> 8) & 0xFF;
    const b = value & 0xFF;
    return { r, g, b, a };
}

function formatColorPreview(rgba: { r: number; g: number; b: number; a: number; }): string {
    const { r, g, b, a } = rgba;
    const alpha = (a / 255).toFixed(2);

    // Convert to hex color for Monaco's HTML sanitizer
    // Monaco only allows color:#RRGGBB; and background-color:#RRGGBB; in span style attributes when isTrusted is set
    const hexColor = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
    return `<span style="color:${hexColor};">rgba(${r}, ${g}, ${b}, ${alpha})</span>`;
}

export function createHoverProvider(
    editorRef: { current: editor.ICodeEditor | null },
    decompileResultRef: { current: DecompileResult | undefined },
    classListRef: { current: ClassFilePath[] | undefined }
) {
    return {
        provideHover(model: editor.ITextModel, position: IPosition) {
            const token = findTokenAtPosition(editorRef.current!, decompileResultRef.current, classListRef.current, position, false);

            // Check for tokens first (classes, methods, fields, etc.)
            if (token) {
                const startPos = model.getPositionAt(token.start);
                const endPos = model.getPositionAt(token.start + token.length);
                const range = new Range(startPos.lineNumber, startPos.column, endPos.lineNumber, endPos.column);

                const contents: IMarkdownString[] = [];

                // Format class name for display
                const formattedClassName = dottedClassNameFromClassName(token.className);

                switch (token.type) {
                    case 'class':
                        contents.push({
                            value: `**类型**\n\n\`\`\`java\n${formattedClassName}\n\`\`\``
                        });
                        break;

                    case 'field':
                        const fieldType = formatDescriptor(token.descriptor);
                        contents.push({
                            value: `**字段**\n\n\`\`\`java\n${fieldType} ${token.name}\n\`\`\`\n\n**声明类：** \`${formattedClassName}\``
                        });
                        break;

                    case 'method':
                        const signature = formatDescriptor(token.descriptor);
                        contents.push({
                            value: `**方法**\n\n\`\`\`java\n${token.name}${signature}\n\`\`\`\n\n**声明类：** \`${formattedClassName}\``
                        });
                        break;

                    case 'parameter':
                    case 'local':
                        return null;
                }

                return {
                    range,
                    contents
                };
            }

            // Check for integer literals
            const wordAtPosition = model.getWordAtPosition(position);
            if (!wordAtPosition) {
                return null;
            }

            // Get the actual text including any prefix characters (-, 0x, etc.)
            const lineContent = model.getLineContent(position.lineNumber);
            const wordStart = wordAtPosition.startColumn - 1;
            const wordEnd = wordAtPosition.endColumn - 1;

            // Expand to include minus sign if present
            let expandedStart = wordStart;
            if (expandedStart > 0 && lineContent[expandedStart - 1] === '-') {
                expandedStart--;
            }

            const literalText = lineContent.substring(expandedStart, wordEnd);
            const literal = parseIntegerLiteral(literalText);

            if (!literal) {
                return null;
            }

            const contents: IMarkdownString[] = [];
            const { value } = literal;

            // Build hover content
            let hoverText = `**整数字面量**\n\n`;
            hoverText += `**十进制：** \`${value}\`\n\n`;

            // Show hex representation
            if (value >= 0) {
                hoverText += `**十六进制：** \`0x${value.toString(16).toUpperCase()}\`\n\n`;
            } else {
                // For negative numbers, show both signed and unsigned interpretations
                const unsigned = value >>> 0; // Convert to unsigned 32-bit
                hoverText += `**十六进制（有符号）：** \`-0x${(-value).toString(16).toUpperCase()}\`\n\n`;
                hoverText += `**十六进制（无符号 32 位）：** \`0x${unsigned.toString(16).toUpperCase()}\`\n\n`;
            }

            // Show color preview for values that could be colors
            // Typically ARGB format in Java, show if value fits in 32 bits
            if (value >= 0 && value <= 0xFFFFFFFF) {
                const rgba = intToRGBA(value);
                hoverText += `**颜色（ARGB）：** ${formatColorPreview(rgba)}`;
            } else if (value < 0 && value >= -0x80000000) {
                // Negative values as unsigned 32-bit
                const unsigned = value >>> 0;
                const rgba = intToRGBA(unsigned);
                hoverText += `**颜色（ARGB）：** ${formatColorPreview(rgba)}`;
            }

            contents.push({
                value: hoverText,
                supportHtml: true,
                isTrusted: true
            });

            const range = new Range(
                position.lineNumber,
                expandedStart + 1,
                position.lineNumber,
                wordEnd + 1
            );

            return {
                range,
                contents
            };
        }
    };
}
