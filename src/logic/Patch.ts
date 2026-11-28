import { structuredPatch } from "diff";
import type { ClassFilePath } from "../utils/Names";

export type PatchFileState = "added" | "deleted" | "modified";

export interface PatchFile {
    /** Source path inside the patch, e.g. net/minecraft/client/Minecraft.java */
    path: string;
    state: PatchFileState;
    oldSource: string;
    newSource: string;
}

/** The .java path a class file is shown as in the patch. */
export function sourcePathOf(file: ClassFilePath): string {
    return file.replace(/\.class$/, ".java");
}

/** Builds a git-style unified diff of the given files; files without line changes are left out. */
export function buildPatch(files: PatchFile[]): string {
    const parts: string[] = [];
    for (const file of files) {
        const oldPath = file.state === "added" ? "/dev/null" : `a/${file.path}`;
        const newPath = file.state === "deleted" ? "/dev/null" : `b/${file.path}`;
        const oldSource = file.state === "added" ? "" : file.oldSource;
        const newSource = file.state === "deleted" ? "" : file.newSource;
        const patch = structuredPatch(oldPath, newPath, oldSource, newSource, undefined, undefined, { context: 3 });
        if (patch.hunks.length === 0) continue;

        const lines = [`diff --git a/${file.path} b/${file.path}`];
        if (file.state === "added") lines.push("new file mode 100644");
        if (file.state === "deleted") lines.push("deleted file mode 100644");
        lines.push(`--- ${oldPath}`, `+++ ${newPath}`);
        for (const hunk of patch.hunks) {
            lines.push(`@@ -${hunkRange(hunk.oldStart, hunk.oldLines)} +${hunkRange(hunk.newStart, hunk.newLines)} @@`);
            lines.push(...hunk.lines);
        }
        parts.push(lines.join("\n") + "\n");
    }
    return parts.join("");
}

function hunkRange(start: number, count: number): string {
    // jsdiff numbers an empty range from the line after it; unified diffs use the line before
    if (count === 0) return `${start - 1},0`;
    return count === 1 ? `${start}` : `${start},${count}`;
}
