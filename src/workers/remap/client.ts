import * as Comlink from "comlink";
import { openJarEntries } from "../../utils/Jar";
import { shareJar } from "../../utils/SharedJar";
import { classNameFromClassFilePath, isClassFilePath, toClassFilePath } from "../../utils/Names";
import { writeZip } from "./zip";
import type { MappingsInfo, RemapClassJob, RemapIndexResult, RemapWorker, RemapWorkerResult, RemapWorkerStats } from "./worker";
import type { ClassFilePath } from "../../utils/Names";
import type { LoadedMappings } from "../../logic/mappings/MappingSets";

const batchSize = 8;
const maxWorkers = 8;

function createWorker() {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module", name: "jar-remapper" });
    return {
        c: Comlink.wrap<RemapWorker>(worker),
        w: worker,
    };
}

export interface RemapOptions {
    /** Keep the classes inflated by the index pass for the remap pass (more memory, less work). */
    reuseDecompressedClasses?: boolean;
    /** Deflate the remapped classes (smaller cached jar, slower to write and read). */
    compress?: boolean;
}

export async function remapMinecraftJar(
    version: string,
    jarBlob: Blob,
    mappings: LoadedMappings,
    onProgress?: (percent: number) => void,
    options: RemapOptions = {},
): Promise<Blob> {
    const reuse = options.reuseDecompressedClasses ?? false;
    const compress = options.compress ?? false;
    const mappingsBlob = mappings.blob;
    const mappingsInfo: MappingsInfo = {
        format: mappings.format,
        sourceNamespace: mappings.sourceNamespace,
        targetNamespace: mappings.targetNamespace,
    };
    const startTime = performance.now();
    const threads = Math.max(1, Math.min(maxWorkers, (navigator.hardwareConcurrency || 4) - 1));
    const workers = Array.from({ length: threads }, () => createWorker());

    try {
        // Workers read the JAR from shared memory when the page is cross-origin isolated.
        const [source, entries] = await Promise.all([shareJar(jarBlob), openJarEntries(jarBlob)]);
        const setupMs = performance.now() - startTime;
        const classPaths = Object.keys(entries).filter(isClassFilePath);
        if (classPaths.length === 0) {
            return writeZip([]);
        }

        // Every worker parses the mappings once, alongside the index pass; they stay loaded for the
        // remap pass. Only the first one also reports the class names.
        const classMapStartTime = performance.now();
        const mappingLoads = workers.map((worker, i) => worker.c.loadMappings(mappingsBlob, mappingsInfo, i === 0));
        mappingLoads.forEach(load => load.catch(() => undefined));

        onProgress?.(0);

        let indexed = 0;
        const indexLogger = onProgress ? Comlink.proxy((count: number) => {
            indexed += count;
            onProgress(Math.round((indexed / classPaths.length) * 50));
        }) : undefined;

        let stateBuffer = new SharedArrayBuffer(Uint32Array.BYTES_PER_ELEMENT);
        let state = new Uint32Array(stateBuffer);
        state[0] = 0;

        const remapIndexStartTime = performance.now();
        const remapIndexResults = await Promise.all(workers.map(worker =>
            worker.c.buildRemapIndex(source, classPaths, stateBuffer, batchSize, reuse, indexLogger)
        ));
        const remapIndexMs = performance.now() - remapIndexStartTime;
        const obfToDeobf = (await Promise.all(mappingLoads))[0] ?? new Map<string, string>();
        const classMapLoadMs = performance.now() - classMapStartTime;
        const jobs = createRemapJobs(classPaths, obfToDeobf);
        const workerJobs = reuse ? splitJobsByOwner(jobs, remapIndexResults) : null;
        const remapIndex = mergeRemapIndexes(remapIndexResults);
        clearRemapIndexes(remapIndexResults);

        if (jobs.length === 0) {
            return writeZip([]);
        }

        onProgress?.(50);

        let remapped = 0;
        const remapLogger = onProgress ? Comlink.proxy((count: number) => {
            remapped += count;
            onProgress(50 + Math.round((remapped / jobs.length) * 50));
        }) : undefined;

        stateBuffer = new SharedArrayBuffer(Uint32Array.BYTES_PER_ELEMENT);
        state = new Uint32Array(stateBuffer);
        state[0] = 0;

        let workerResults;

        try {
            workerResults = await Promise.all(workers.map((worker, i) => workerJobs
                // Each worker remaps the classes it already holds, with its own counter.
                ? worker.c.remapClasses(remapIndex, workerJobs[i], new SharedArrayBuffer(Uint32Array.BYTES_PER_ELEMENT), batchSize, compress, remapLogger)
                : worker.c.remapClasses(remapIndex, jobs, stateBuffer, batchSize, compress, remapLogger)
            ));
        } finally {
            remapIndex.classData.length = 0;
            remapIndex.memberData.length = 0;
        }

        const timings = mergeStats(workerResults.map(result => result.stats));
        const results = workerResults.flatMap(result => result.entries).sort((a, b) => a.name.localeCompare(b.name));
        const zipStartTime = performance.now();
        const blob = writeZip(results);
        const zipMs = performance.now() - zipStartTime;
        const totalMs = performance.now() - startTime;
        const remapMs = timings.loadMappingsMs + timings.readMs + timings.remapMs + timings.crcMs + timings.compressMs;
        console.log(`Remapped ${results.length} classes for ${version} (${mappings.mappingId} ${mappings.identity}): indexing=${formatMs(remapIndexMs)} remapping=${formatMs(remapMs)} total=${formatMs(totalMs)}`);
        console.log(
            `[remap:${version}] workers=${threads} classes=${timings.classes} ` +
            `setup=${formatMs(setupMs)} classMapLoad=${formatMs(classMapLoadMs)} remapIndex=${formatMs(remapIndexMs)} loadMappings=${formatMs(timings.loadMappingsMs)} ` +
            `read=${formatMs(timings.readMs)} remap=${formatMs(timings.remapMs)} crc=${formatMs(timings.crcMs)} ` +
            `compress=${formatMs(timings.compressMs)} zip=${formatMs(zipMs)} ` +
            `stored=${timings.storedClasses} deflated=${timings.compressedClasses} ` +
            `input=${formatBytes(timings.uncompressedBytes)} output=${formatBytes(timings.outputBytes)}`
        );
        onProgress?.(100);
        return blob;
    } finally {
        await cleanupWorkers(workers);
    }
}

async function cleanupWorkers(workers: ReturnType<typeof createWorker>[]): Promise<void> {
    await Promise.allSettled(workers.map(async worker => {
        try {
            await worker.c.dispose();
        } catch (error) {
            console.warn("Failed to dispose remap worker cleanly", error);
        } finally {
            worker.c[Comlink.releaseProxy]();
            worker.w.terminate();
        }
    }));
}

function createRemapJobs(paths: string[], obfToDeobf: Map<string, string>): RemapClassJob[] {
    const jobs: RemapClassJob[] = [];
    const seenTargets = new Set<string>();

    for (const path of paths) {
        if (!isClassFilePath(path)) continue;

        const className = classNameFromClassFilePath(path);
        const mappedClassName = obfToDeobf.get(className) ?? className;
        const targetPath = toClassFilePath(mappedClassName);

        if (seenTargets.has(targetPath)) {
            console.warn(`Skipping duplicate remapped class target: ${targetPath}`);
            continue;
        }

        seenTargets.add(targetPath);
        jobs.push({ sourcePath: path, targetPath });
    }

    return jobs;
}

/** Gives each remap job to the worker that kept its class bytes from the index pass. */
function splitJobsByOwner(jobs: RemapClassJob[], indexes: RemapIndexResult[]): RemapClassJob[][] {
    const owner = new Map<ClassFilePath, number>();
    indexes.forEach((index, i) => index.keptPaths?.forEach(path => owner.set(path, i)));
    const split: RemapClassJob[][] = indexes.map(() => []);
    for (const job of jobs) {
        split[owner.get(job.sourcePath) ?? 0].push(job);
    }
    return split;
}

function mergeRemapIndexes(indexes: { classData: string[], memberData: string[] }[]): { classData: string[], memberData: string[] } {
    return {
        classData: indexes.flatMap(index => index.classData),
        memberData: indexes.flatMap(index => index.memberData),
    };
}

function clearRemapIndexes(indexes: { classData: string[], memberData: string[] }[]): void {
    for (const index of indexes) {
        index.classData.length = 0;
        index.memberData.length = 0;
    }
}

function mergeStats(stats: RemapWorkerStats[]): RemapWorkerStats {
    return stats.reduce<RemapWorkerStats>((total, stat) => ({
        classes: total.classes + stat.classes,
        loadMappingsMs: total.loadMappingsMs + stat.loadMappingsMs,
        readMs: total.readMs + stat.readMs,
        remapMs: total.remapMs + stat.remapMs,
        crcMs: total.crcMs + stat.crcMs,
        compressMs: total.compressMs + stat.compressMs,
        compressedClasses: total.compressedClasses + stat.compressedClasses,
        storedClasses: total.storedClasses + stat.storedClasses,
        uncompressedBytes: total.uncompressedBytes + stat.uncompressedBytes,
        outputBytes: total.outputBytes + stat.outputBytes,
    }), {
        classes: 0,
        loadMappingsMs: 0,
        readMs: 0,
        remapMs: 0,
        crcMs: 0,
        compressMs: 0,
        compressedClasses: 0,
        storedClasses: 0,
        uncompressedBytes: 0,
        outputBytes: 0,
    });
}

function formatMs(ms: number): string {
    return `${Math.round(ms)}ms`;
}

function formatBytes(bytes: number): string {
    if (bytes < 1024 * 1024) {
        return `${Math.round(bytes / 1024)}KiB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(1)}MiB`;
}

export type { RemapWorkerResult };
