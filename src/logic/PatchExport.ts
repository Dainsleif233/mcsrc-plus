import { firstValueFrom } from "rxjs";
import { decompileClass, getDecompilerOptions } from "./Decompiler";
import { getLeftDiff, getRightDiff, type ChangeState } from "./Diff";
import type { MinecraftJar } from "./MinecraftApi";
import { displayLambdas } from "./Settings";
import { buildPatch, sourcePathOf, type PatchFile } from "./Patch";
import { classNameFromClassFilePath, type ClassFilePath } from "../utils/Names";
import * as worker from "../workers/decompile/client";

export interface PatchExportProgress {
    done: number;
    total: number;
}

export interface PatchExportResult {
    patch: string;
    fileName: string;
}

function sideLabel(jar: MinecraftJar): string {
    return `${jar.version}@${jar.mapping}`;
}

/** Decompiles both sides of each selected class and returns the patch. */
export async function exportDiffPatch(
    files: { file: ClassFilePath; state: ChangeState; }[],
    onProgress: (progress: PatchExportProgress) => void,
    signal: AbortSignal,
): Promise<PatchExportResult> {
    const [left, right] = await Promise.all([
        firstValueFrom(getLeftDiff().jar),
        firstValueFrom(getRightDiff().jar),
    ]);
    await worker.setOptions(getDecompilerOptions(displayLambdas.value));

    const decompile = async (jar: MinecraftJar, file: ClassFilePath) =>
        (await decompileClass(classNameFromClassFilePath(file), jar.jar)).source;

    const patchFiles: PatchFile[] = [];
    onProgress({ done: 0, total: files.length });
    for (const [index, { file, state }] of files.entries()) {
        if (signal.aborted) throw new DOMException("已取消", "AbortError");
        const [oldSource, newSource] = await Promise.all([
            state === "added" ? "" : decompile(left, file),
            state === "deleted" ? "" : decompile(right, file),
        ]);
        patchFiles.push({ path: sourcePathOf(file), state, oldSource, newSource });
        onProgress({ done: index + 1, total: files.length });
    }

    const fileName = `${sideLabel(left)}..${sideLabel(right)}.patch`.replace(/[\\/:*?"<>|]/g, "_");
    return { patch: buildPatch(patchFiles), fileName };
}
