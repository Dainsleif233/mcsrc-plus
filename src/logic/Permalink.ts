import { SITE_NAME } from "../SiteConfig";
import { combineLatest } from "rxjs";
import { resetPermalinkAffectingSettings, supportsPermalinking } from "./Settings";
import {
    diffLeftSelectedMapping, diffLeftSelectedMinecraftVersion, diffSelectionSide, diffView, vineflowerVersion,
    selectedFile, selectedLines, selectedMapping, selectedMinecraftVersion, type MappingRequest
} from "./State";
import { formatVersionWithMapping, isMappingId, parseVersionWithMapping, type MappingId } from "./mappings/MappingSets";
import { vineflowerVersionToPermalinkVersion } from "./vineflower/versions";
import { outerClassFilePath, toClassFilePath, withoutClassExtension, type ClassFilePath } from "../utils/Names";

export interface State {
    version: number; // Allows us to change the permalink structure in the future
    minecraftVersion: string;
    /** Mapping set encoded as "<version>@<mapping>"; undefined for links without one (default mapping). */
    mapping?: MappingId;
    file: ClassFilePath | undefined;
    selectedLines: {
        line: number;
        lineEnd?: number;
    } | null;
    symbol?: SymbolLink;
    diff?: {
        leftMinecraftVersion: string;
        leftMapping?: MappingId;
        selectionSide?: 'left' | 'right'; // if it's undefined, default to right
    };
}

export interface FieldSymbolLink {
    type: 'field';
    name: string;
    owner?: string;
}

export interface MethodSymbolLink {
    type: 'method';
    name: string;
    parameterTypes: string[];
    owner?: string;
}

export type SymbolLink = FieldSymbolLink | MethodSymbolLink;

export function symbolPermalink(minecraftVersion: string, className: string, symbol: SymbolLink, mapping?: MappingId | null): string {
    const name = encodeURIComponent(symbol.name);
    const version = encodeVersionSegment(minecraftVersion, mapping);
    if (symbol.type === 'field') return `/2/${version}/${className}#${name}`;

    return `/2/${version}/${className}#${name}(${symbol.parameterTypes.join(',')})`;
}

/** "1.12.2" + "feather" -> "1.12.2@feather" (the "@" is kept readable). */
export function encodeVersionSegment(minecraftVersion: string, mapping?: MappingId | MappingRequest | null): string {
    const formatted = formatVersionWithMapping(minecraftVersion, isMappingId(mapping) ? mapping : null);
    return encodeURIComponent(formatted).replace(/%40/g, '@');
}

function decodeVersionSegment(segment: string): { version: string; mapping?: MappingId } {
    return parseVersionWithMapping(decodeURIComponent(segment));
}

const DEFAULT_STATE: State = {
    version: 2,
    minecraftVersion: "",
    file: undefined,
    selectedLines: null
};

export const parsePathToState = (path: string): State | null => {
    const symbolMatch = path.match(/#([^:()]+)(?:\(([^()]*)\))?$/);
    const lineMatch = path.match(/(?:#|%23)([LR])(\d+)(?:-(\d+))?$/);
    if (symbolMatch && !lineMatch && path.startsWith('2/') && !path.startsWith('2/diff/')) {
        const symbolPath = path.slice(0, symbolMatch.index).match(/^2\/((?:\d|[abc]\d|rd-|inf-)[^/]*)\/(.+)$/);
        if (!symbolPath) return null;
        const { minecraftVersion, mapping } = parsePathToState(`2/${symbolPath[1]}`)!;
        const className = decodeURIComponent(symbolPath[2]);
        const name = decodeURIComponent(symbolMatch[1]);
        let symbol: SymbolLink;
        if (symbolMatch[2] !== undefined) {
            symbol = {
                type: 'method', name, owner: className,
                parameterTypes: decodeURIComponent(symbolMatch[2]).split(',').filter(Boolean)
            };
        } else {
            symbol = { type: 'field', name, owner: className };
        }
        return {
            ...DEFAULT_STATE,
            minecraftVersion,
            ...(mapping ? { mapping } : {}),
            file: outerClassFilePath(toClassFilePath(className)),
            symbol
        };
    }
    if (!/^\d+(?:\/|$)/.test(path)) return null;

    // Check for line number marker (e.g., #L123 or #L10-20, or #R123)
    // In normal mode L stands for line
    // In diff mode L stands for left, R stands for right
    // L & R cannot be mixed
    let lineNumber: number | null = null;
    let lineEnd: number | null = null;
    let diffSide: 'left' | 'right' | undefined = undefined;
    if (lineMatch) {
        if (!lineMatch[1] || !lineMatch[2]) {
            return null;
        }

        diffSide = lineMatch[1] === 'L' ? 'left' : 'right';
        lineNumber = parseInt(lineMatch[2], 10);
        if (lineMatch[3]) {
            lineEnd = parseInt(lineMatch[3], 10);
        }
        path = path.substring(0, lineMatch.index);
    }

    const segments = path.split('/').filter(s => s.length > 0);

    if (segments.length < 2) {
        return null;
    }

    const version = parseInt(segments[0], 10);

    if (segments[1] === 'diff') {
        if (segments.length < 4) {
            return null;
        }
        const left = decodeVersionSegment(segments[2]);
        const right = decodeVersionSegment(segments[3]);
        const filePath = segments.slice(4).join('/');
        const supportsLineNumbers = version === 2;
        return {
            version: DEFAULT_STATE.version, // Version 1 diff links have no line selection and can be safely upgraded.
            minecraftVersion: right.version,
            ...(right.mapping ? { mapping: right.mapping } : {}),
            file: filePath ? toClassFilePath(filePath) : undefined,
            selectedLines: supportsLineNumbers && lineNumber ? { line: lineNumber, lineEnd: lineEnd || undefined } : null,
            diff: {
                leftMinecraftVersion: left.version,
                ...(left.mapping ? { leftMapping: left.mapping } : {}),
                ...(supportsLineNumbers && diffSide ? { selectionSide: diffSide } : {})
            }
        };
    }

    const parsedVersion = decodeVersionSegment(segments[1]);
    let minecraftVersion = parsedVersion.version;
    const filePath = segments.slice(2).join('/');

    // Backwards compatibility with the incorrect version name used previously
    if (minecraftVersion == "25w45a") {
        minecraftVersion = "25w45a_unobfuscated";
    }

    // #R not available in normal mode
    if (diffSide === 'right') {
        lineNumber = null;
        lineEnd = null;
    }

    return {
        version,
        minecraftVersion,
        ...(parsedVersion.mapping ? { mapping: parsedVersion.mapping } : {}),
        file: filePath ? toClassFilePath(filePath) : undefined,
        selectedLines: lineNumber ? { line: lineNumber, lineEnd: lineEnd || undefined } : null
    };
};

export const getInitialState = (): State => {
    const pathname = window.location.pathname;
    const hash = window.location.hash;

    const newStyle = pathname !== '/' && pathname !== '';

    // Use pathname if it's not just "/" (new style), otherwise use hash (old style)
    let path = newStyle
        ? pathname.slice(1) // Remove leading /
        : (hash.startsWith('#/') ? hash.slice(2) : (hash.startsWith('#') ? hash.slice(1) : ''));

    // For pathname-based links, append line fragments and /2/ symbol fragments.
    if (newStyle && (hash.startsWith('#L') || hash.startsWith('#R') || (path.startsWith('2/') && hash.startsWith('#')))) {
        path += hash;
    }

    try {
        const state = parsePathToState(path);
        if (state === null) {
            return DEFAULT_STATE;
        }

        resetPermalinkAffectingSettings();
        return state;
    } catch (e) {
        console.error("Error parsing permalink:", e);
        return DEFAULT_STATE;
    }
};

if (typeof window !== "undefined") {
    window.addEventListener('load', () => {
        combineLatest([
            selectedMinecraftVersion,
            diffLeftSelectedMinecraftVersion,
            selectedFile,
            selectedLines,
            supportsPermalinking,
            diffView,
            diffSelectionSide,
            vineflowerVersion,
            selectedMapping,
            diffLeftSelectedMapping,
        ]).subscribe(([
            minecraftVersion,
            diffLeftMinecraftVersion,
            file,
            selectedLines,
            supported,
            diffView,
            diffSelectionSide,
            vineflowerVersion,
            mapping,
            diffLeftMapping,
        ]) => {
            if (!file && !diffView) {
                window.location.hash = '';
                window.history.replaceState(window.history.state ?? {}, '', '/');
                document.title = SITE_NAME;
                return;
            }

            const title = file
                ? withoutClassExtension(file.split('/').pop() || file)
                : SITE_NAME;

            if (!supported) {
                window.location.hash = '';
                window.history.replaceState(window.history.state ?? {}, '', '/');
                document.title = title;
                return;
            }

            let url = `/${vineflowerVersionToPermalinkVersion(vineflowerVersion)}/`;

            if (diffView) {
                url += `diff/${encodeVersionSegment(diffLeftMinecraftVersion ?? "", diffLeftMapping)}/${encodeVersionSegment(minecraftVersion ?? "", mapping)}`;
                if (file) {
                    url += `/${withoutClassExtension(file)}`;
                }

                if (selectedLines) {
                    const side = diffSelectionSide === 'left' ? 'L' : 'R';

                    const { line, lineEnd } = selectedLines;
                    if (lineEnd && lineEnd !== line) {
                        url += `#${side}${Math.min(line, lineEnd)}-${Math.max(line, lineEnd)}`;
                    } else {
                        url += `#${side}${line}`;
                    }
                }
            } else {
                url += `${encodeVersionSegment(minecraftVersion ?? "", mapping)}/${withoutClassExtension(file!)}`;

                if (selectedLines) {
                    const { line, lineEnd } = selectedLines;
                    if (lineEnd && lineEnd !== line) {
                        url += `#L${Math.min(line, lineEnd)}-${Math.max(line, lineEnd)}`;
                    } else {
                        url += `#L${line}`;
                    }
                }
            }

            window.history.replaceState(window.history.state ?? {}, '', url);
            document.title = title;
        });
    });
}
