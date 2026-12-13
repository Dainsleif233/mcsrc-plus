import {
    BehaviorSubject, catchError, combineLatest, defer, distinctUntilChanged, EMPTY, mergeMap,
    filter, finalize, from, map, Observable, shareReplay, Subject, switchMap, tap, type Subscriber
} from "rxjs";
import { fromFetch } from "rxjs/fetch";
import { agreedEula, autoDownloadJars, compressRemappedJars, downloadedJars, persistStorage, reuseDecompressedClasses } from "./Settings";
import { consumeResponseWithProgress, HttpStreamReader, openJar, type Jar } from "../utils/Jar";
import { read } from "@katana-project/zip";
import { selectedMapping, selectedMinecraftVersion, type MappingRequest } from "./State";
import { preferredMapping } from "./Settings";
import {
    getMappingSet, isUnobfuscatedVersion, registerKnownVersions, resolveMapping,
    type LoadedMappings, type MappingId, type MappingLoadContext,
} from "./mappings/MappingSets";
import { remapMinecraftJar } from "../workers/remap/client";

import EXPERIMENTAL_VERSIONS from "./experimental_versions.json";
import { unwrapServerJar } from "../utils/ServerJar";
import { minecraftJarSide } from "../SiteConfig";

const CACHE_NAME = 'mcsrc-v1';
const VERSIONS_URL = "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";
const JAVA_RUNTIMES_URL = "https://piston-meta.mojang.com/v1/products/java-runtime/2ec0cc96c44e5a76b9c8b7c39df7210883d12871/all.json";

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type Manifest = { [key: string]: Json };

export interface JavaRuntime {
    availability: { group: number; progress: number };
    manifest: { url: string; sha1: string; size: number };
    version: { name: string; released: string };
}

export type JavaRuntimes = Record<string, Record<string, JavaRuntime[]>>;

interface VersionsList {
    versions: VersionListEntry[]
}

export interface VersionListEntry {
    id: string;
    type: string;
    url: string;
    time: string;
    releaseTime: string;
    sha1: string;
}

interface VersionManifest {
    id: string;
    downloads: {
        client?: VersionDownload;
        server?: VersionDownload;
        client_mappings?: VersionDownload;
        server_mappings?: VersionDownload;
        [key: string]: VersionDownload | undefined;
    };
}

interface VersionDownload {
    url: string;
    sha1?: string;
}

export interface MinecraftJar {
    version: string;
    /** The mapping set the jar was remapped with ("none" for the original jar). */
    mapping: MappingId;
    jar: Jar;
    blob: Blob;
    metadata: MinecraftJarMetadata;
}

export interface MinecraftJarMetadata {
    jarSha1?: string;
    mappingId: MappingId;
    /** Identifies the exact mapping file(s), e.g. the Mojang mappings sha1 or "1.16.5+build.10". */
    mappingsIdentity?: string;
    remapped: boolean;
}

export const minecraftVersions = agreedEula.observable.pipe(
    filter(agreed => agreed),
    switchMap(() => from(fetchVersions())),
    tap(versions => {
        registerKnownVersions(versions);
        // On inital load, if we dont have a version selected or the selected version is not valid, default to the latest version.
        const currentVersion = selectedMinecraftVersion.value;
        const isValid = currentVersion !== null && versions.some(v => v.id === currentVersion);

        if (!isValid && versions.length > 0) {
            // Select the latest stable release version if it exists, otherwise fall back to the latest version
            const latestRelease = versions.find(v => v.type === "release");
            const defaultVersion = latestRelease ? latestRelease.id : versions[0].id;
            selectedMinecraftVersion.next(defaultVersion);
        }
    }),
    shareReplay({ bufferSize: 1, refCount: false })
);

export const minecraftVersionIds = minecraftVersions.pipe(
    map(versions => versions.map(v => v.id))
);

export interface MinecraftLoadProgress {
    version: string;
    mapping: MappingId;
    stage: "downloading" | "waiting" | "remapping" | "opening";
    percent: number;
}

/** Every jar being loaded right now (downloads overlap, see MAX_CONCURRENT_LOADS). */
export const minecraftLoadProgress = new BehaviorSubject<MinecraftLoadProgress[]>([]);

function setLoadProgress(progress: MinecraftLoadProgress) {
    const others = minecraftLoadProgress.value.filter(item => item.version !== progress.version || item.mapping !== progress.mapping);
    minecraftLoadProgress.next([...others, progress]);
}

function clearLoadProgress(version: string, mapping: MappingId) {
    minecraftLoadProgress.next(minecraftLoadProgress.value.filter(item => item.version !== version || item.mapping !== mapping));
}

/**
 * Jars loaded at once. Downloads and mapping loads overlap; remapping uses every core, so it runs
 * one jar at a time (see remapLock).
 */
const MAX_CONCURRENT_LOADS = 2;

/** Runs tasks one after another, in the order they asked. */
class SerialLock {
    #tail: Promise<unknown> = Promise.resolve();

    run<T>(task: () => Promise<T>): Promise<T> {
        const result = this.#tail.then(task);
        this.#tail = result.catch(() => undefined);
        return result;
    }
}

const remapLock = new SerialLock();
export const queuedMinecraftJars = new BehaviorSubject<{ version: string; mapping: MappingId }[]>([]);

interface MinecraftLoadRequest {
    version: VersionListEntry;
    mapping: MappingId;
    subscriber: Subscriber<MinecraftJar>;
}

const minecraftLoadRequests = new Subject<MinecraftLoadRequest>();
const pendingMinecraftLoads = new Set<MinecraftLoadRequest>();

function updateQueuedVersions() {
    queuedMinecraftJars.next(Array.from(pendingMinecraftLoads, request => ({ version: request.version.id, mapping: request.mapping })));
}

function removePendingLoad(request: MinecraftLoadRequest) {
    if (pendingMinecraftLoads.delete(request)) {
        updateQueuedVersions();
    }
}

minecraftLoadRequests.pipe(
    mergeMap(request => {
        removePendingLoad(request);
        if (request.subscriber.closed) {
            return EMPTY;
        }

        // Keep the queue subscribed until the promise settles, even if the selected version changes.
        return defer(() => downloadMinecraftJar(request.version, request.mapping)).pipe(
            tap(request.subscriber),
            catchError(() => EMPTY),
            finalize(() => clearLoadProgress(request.version.id, request.mapping))
        );
    }, MAX_CONCURRENT_LOADS)
).subscribe();

function queueMinecraftJar(version: VersionListEntry, mapping: MappingId): Observable<MinecraftJar> {
    return new Observable(subscriber => {
        const request = { version, mapping, subscriber };
        pendingMinecraftLoads.add(request);
        updateQueuedVersions();
        minecraftLoadRequests.next(request);
        return () => removePendingLoad(request);
    });
}

export interface PendingJarDownload {
    key: string;
    version: string;
    mapping: MappingId;
}

/** Jars waiting for the user to press Download (see awaitJarDownloadApproval). */
export const pendingJarDownloads = new BehaviorSubject<PendingJarDownload[]>([]);
const approvedJarDownloads = new BehaviorSubject<ReadonlySet<string>>(new Set());

function jarDownloadKey(version: string, mapping: MappingId): string {
    return `${version}@${mapping}`;
}

export function approveJarDownload(key: string) {
    if (approvedJarDownloads.value.has(key)) return;
    approvedJarDownloads.next(new Set([...approvedJarDownloads.value, key]));
}

function rememberDownloadedJar(key: string) {
    if (!downloadedJars.value.includes(key)) {
        // Keep the list bounded; the oldest entries fall off first.
        downloadedJars.value = [...downloadedJars.value, key].slice(-200);
    }
}

/**
 * Emits once the jar may be downloaded: right away when automatic downloads are on or the jar was
 * downloaded before, otherwise after approveJarDownload is called for it.
 */
function awaitJarDownloadApproval(version: string, mapping: MappingId): Observable<void> {
    const key = jarDownloadKey(version, mapping);
    return new Observable<void>(subscriber => {
        const entry: PendingJarDownload = { key, version, mapping };
        let pending = false;
        const removePending = () => {
            if (!pending) return;
            pending = false;
            pendingJarDownloads.next(pendingJarDownloads.value.filter(item => item !== entry));
        };
        const subscription = combineLatest([autoDownloadJars.observable, approvedJarDownloads]).subscribe(([auto, approved]) => {
            if (auto || approved.has(key) || downloadedJars.value.includes(key)) {
                removePending();
                subscriber.next();
                subscriber.complete();
            } else if (!pending) {
                pending = true;
                pendingJarDownloads.next([...pendingJarDownloads.value.filter(item => item.key !== key), entry]);
            }
        });
        return () => {
            subscription.unsubscribe();
            removePending();
        };
    });
}

export interface FailedJarDownload extends PendingJarDownload {
    message: string;
}

/** Jars whose download, remap or open failed, waiting for the user to press Retry. */
export const failedJarDownloads = new BehaviorSubject<FailedJarDownload[]>([]);
const jarRetries = new Subject<string>();

export function retryJarDownload(key: string) {
    jarRetries.next(key);
}

/** Shows the failure in the download card and emits once the user asks to try again. */
function awaitJarRetry(version: string, mapping: MappingId, error: unknown): Observable<void> {
    const key = jarDownloadKey(version, mapping);
    const message = error instanceof Error ? error.message : String(error);
    return new Observable<void>(subscriber => {
        const entry: FailedJarDownload = { key, version, mapping, message };
        failedJarDownloads.next([...failedJarDownloads.value.filter(item => item.key !== key), entry]);
        const subscription = jarRetries.pipe(filter(retried => retried === key)).subscribe(() => {
            subscriber.next();
            subscriber.complete();
        });
        return () => {
            subscription.unsubscribe();
            failedJarDownloads.next(failedJarDownloads.value.filter(item => item !== entry));
        };
    });
}

/**
 * Waits for the download to be approved, then loads the jar. A failure never ends the shared jar
 * stream: it is shown with a Retry button, and choosing another version or mapping moves on as usual.
 */
function loadMinecraftJar(version: VersionListEntry, mapping: MappingId): Observable<MinecraftJar> {
    const attempt = (): Observable<MinecraftJar> => queueMinecraftJar(version, mapping).pipe(
        tap(() => rememberDownloadedJar(jarDownloadKey(version.id, mapping))),
        catchError((error: unknown) => {
            console.error(`Failed to load Minecraft ${version.id} (${mapping} mappings)`, error);
            return awaitJarRetry(version.id, mapping, error).pipe(switchMap(attempt));
        }),
    );
    return awaitJarDownloadApproval(version.id, mapping).pipe(switchMap(attempt));
}

export const REMAPPED_JAR_CACHE_VERSION = 8;

export const minecraftJar = minecraftJarPipeline(selectedMinecraftVersion, selectedMapping).pipe(
    shareReplay({ bufferSize: 1, refCount: false })
);

/**
 * Resolves the mapping request for a version (see resolveMapping) and writes the effective mapping
 * back into the request subject, so the UI and permalinks always show what is loaded.
 */
export function resolvedMappingPipeline(
    version$: Observable<string | null>,
    mapping$: BehaviorSubject<MappingRequest>,
): Observable<{ version: VersionListEntry; mapping: MappingId }> {
    return combineLatest([
        version$.pipe(
            filter(id => id !== null),
            distinctUntilChanged()
        ),
        mapping$.pipe(distinctUntilChanged()),
        minecraftVersions
    ]).pipe(
        map(([versionId, request, versions]) => ({ version: versions.find(v => v.id === versionId), request })),
        filter((selection): selection is { version: VersionListEntry; request: MappingRequest } => selection.version !== undefined),
        switchMap(({ version, request }) => from(resolveMapping(
            version,
            request === "default" ? null : request,
            request === "default" ? null : preferredMapping.value || null,
        )).pipe(
            map(mapping => ({ version, mapping, request })),
        )),
        tap(({ mapping, request }) => {
            if (request !== mapping) {
                // Defer so the current emission completes before the request subject changes
                queueMicrotask(() => {
                    if (mapping$.value === request) mapping$.next(mapping);
                });
            }
        }),
        map(({ version, mapping }) => ({ version, mapping })),
        distinctUntilChanged((a, b) => a.version.id === b.version.id && a.mapping === b.mapping),
    );
}

export function minecraftJarPipeline(
    version$: Observable<string | null>,
    mapping$: BehaviorSubject<MappingRequest>,
): Observable<MinecraftJar> {
    return resolvedMappingPipeline(version$, mapping$).pipe(
        tap(({ version, mapping }) => console.log(`Opening Minecraft jar ${version.id} (${mapping} mappings)`)),
        switchMap(({ version, mapping }) => loadMinecraftJar(version, mapping)),
    );
}

/** fetch(), but a network failure ("Failed to fetch") says which address could not be reached. */
async function fetchOrDescribe(url: string): Promise<Response> {
    try {
        return await fetch(url);
    } catch (error) {
        throw new Error(`无法连接 ${url}（${describeError(error)}）`, { cause: error });
    }
}

async function getJson<T>(url: string): Promise<T> {
    console.log(`Fetching JSON from ${url}`);
    const response = await fetchOrDescribe(url);

    if (!response.ok) {
        throw new Error(`Failed to fetch JSON from ${url}: ${response.statusText}`);
    }

    return response.json();
}

async function fetchVersions(): Promise<VersionListEntry[]> {
    const mojang = await getJson<VersionsList>(VERSIONS_URL);
    // Every version can be opened: at least without mappings ("none"), see mappings/MappingSets.ts
    const allVersions = mojang.versions.concat(EXPERIMENTAL_VERSIONS.versions);
    const versions = allVersions
        .sort((a, b) => b.releaseTime.localeCompare(a.releaseTime));
    return versions;
}

function loadMetadataJson<T>(url: string) {
    return fromFetch(url, {
        selector: async response => {
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${url}`);
            }
            const data = await response.json() as T;
            return { data, lastModified: response.headers.get("Last-Modified") };
        },
    });
}

// Includes versions that cannot be opened by the decompiler.
export function fetchLauncherVersions(): Observable<VersionListEntry[]> {
    return loadMetadataJson<VersionsList>(VERSIONS_URL).pipe(
        map(({ data }) => {
            const versions = [...data.versions, ...EXPERIMENTAL_VERSIONS.versions];
            return versions.sort((left, right) => right.releaseTime.localeCompare(left.releaseTime));
        }),
    );
}

export function fetchLauncherVersionManifest(version: VersionListEntry): Observable<Manifest> {
    return loadMetadataJson<Manifest>(version.url).pipe(map(result => result.data));
}

export function fetchJavaRuntimes() {
    return loadMetadataJson<JavaRuntimes>(JAVA_RUNTIMES_URL);
}

export function isUnobfuscated(version: VersionListEntry): boolean {
    return isUnobfuscatedVersion(version);
}

export function getRemappedJarCacheKey(version: string, download: VersionDownload, mappingId: MappingId, mappingsIdentity: string): string {
    const jarKey = download.sha1 ?? encodeURIComponent(download.url);
    const mappingsKey = encodeURIComponent(mappingsIdentity);
    return `https://mcsrc.dev/cache/remapped-jars/v${REMAPPED_JAR_CACHE_VERSION}/${encodeURIComponent(version)}/${jarKey}/${mappingId}/${mappingsKey}.jar`;
}

/** Jar names include the mapping set so jars of one version with different mappings never share caches. */
export function minecraftJarName(versionId: string, mapping: MappingId): string {
    const name = mapping === "mojmap" || mapping === "none" ? versionId : `${versionId}@${mapping}`;
    return minecraftJarSide === 'server' ? `${name}-server` : name;
}

/** A version's JSON never changes for a given sha1, so it is kept for good. */
async function fetchVersionManifest(version: VersionListEntry): Promise<VersionManifest> {
    if (!version.sha1) {
        return getJson<VersionManifest>(version.url);
    }
    const cacheKey = `https://mcsrc.dev/cache/version-json/v1/${version.sha1}.json`;
    const cache = await openJarCache();
    const cached = await readCachedBlob(cache, cacheKey);
    if (cached) {
        try {
            return JSON.parse(await cached.text()) as VersionManifest;
        } catch (error) {
            console.warn(`Dropping unreadable cache entry ${cacheKey}`, error);
        }
    }
    const manifest = await getJson<VersionManifest>(version.url);
    await writeCachedBlob(cache, cacheKey, new Blob([JSON.stringify(manifest)], { type: "application/json" }));
    return manifest;
}

async function cachedFetch(url: string, onProgress?: (percent: number) => void): Promise<Blob> {
    const cache = await openJarCache();
    const cached = await readCachedBlob(cache, url);
    if (cached) {
        return cached;
    }

    const response = await fetchOrDescribe(url);
    if (!response.ok) {
        throw new Error(`下载 ${url} 失败：HTTP ${response.status} ${response.statusText}`);
    }

    let blob: Blob;
    try {
        blob = await consumeResponseWithProgress(response, onProgress);
    } catch (error) {
        throw new Error(`下载 ${url} 时连接中断（${describeError(error)}）`, { cause: error });
    }

    // Only the body is kept: copying the original headers (Content-Encoding, Content-Length)
    // onto the decoded body can leave an entry the browser cannot read back.
    await writeCachedBlob(cache, url, blob);
    return blob;
}

function describeError(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

async function openJarCache(): Promise<Cache | null> {
    if (!('caches' in window)) return null;
    try {
        return await caches.open(CACHE_NAME);
    } catch (error) {
        console.warn("Cache storage is unavailable", error);
        return null;
    }
}

/** Reads a cached body; an entry that cannot be read back is dropped so the caller downloads it again. */
async function readCachedBlob(cache: Cache | null, key: string): Promise<Blob | undefined> {
    if (!cache) return undefined;
    try {
        const response = await cache.match(key);
        return response ? await response.blob() : undefined;
    } catch (error) {
        console.warn(`Dropping unreadable cache entry ${key}`, error);
        await cache.delete(key).catch(() => undefined);
        return undefined;
    }
}

async function writeCachedBlob(cache: Cache | null, key: string, blob: Blob) {
    try {
        await cache?.put(key, new Response(blob));
    } catch (error) {
        console.warn(`Failed to cache ${key}`, error);
    }
}

/** Prefixes an error with the step that failed, so the download card says where it went wrong. */
async function step<T>(label: string, run: () => Promise<T>): Promise<T> {
    try {
        return await run();
    } catch (error) {
        throw new Error(`${label}：${describeError(error)}`, { cause: error });
    }
}

async function fetchServerJar(download: VersionDownload, onProgress: (percent: number) => void): Promise<Blob> {
    const cacheKey = `https://mcsrc.dev/cache/server-jars/v1/${download.sha1 ?? encodeURIComponent(download.url)}.jar`;
    const cache = await openJarCache();
    const cached = await readCachedBlob(cache, cacheKey);
    if (cached) {
        return cached;
    }

    onProgress(0);
    let blob: Blob | undefined;
    try {
        const bundle = await read(new HttpStreamReader(download.url, onProgress));
        const nestedJar = bundle.entries.find(entry => entry.name.startsWith("META-INF/versions/") && entry.name.endsWith(".jar"));
        if (nestedJar) {
            blob = await nestedJar.blob();
        }
    } catch (error) {
        console.warn("Server jar range download failed, falling back to a full download", error);
    }

    if (!blob) {
        blob = await unwrapServerJar(await cachedFetch(download.url, onProgress));
    }
    await writeCachedBlob(cache, cacheKey, blob);
    return blob;
}

async function downloadMinecraftJar(version: VersionListEntry, mapping: MappingId): Promise<MinecraftJar> {
    setLoadProgress({ version: version.id, mapping, stage: "downloading", percent: 0 });
    console.log(`Downloading Minecraft jar for version: ${version.id} (${mapping} mappings)`);
    const versionManifest = await fetchVersionManifest(version);
    const download = versionManifest.downloads[minecraftJarSide];

    if (!download) {
        throw new Error(`No ${minecraftJarSide} jar available for Minecraft ${version.id}`);
    }

    const { blob, remapped, mappingsIdentity } = await prepareMinecraftJarBlob(version, versionManifest, download, mapping);
    setLoadProgress({ version: version.id, mapping, stage: "opening", percent: 100 });
    const jar = await step("打开 JAR", () => openJar(minecraftJarName(version.id, mapping), blob));
    return {
        version: version.id,
        mapping,
        jar,
        blob,
        metadata: {
            jarSha1: download.sha1,
            mappingId: mapping,
            mappingsIdentity,
            remapped,
        },
    };
}

function mappingContext(versionManifest: VersionManifest): MappingLoadContext {
    return {
        side: minecraftJarSide,
        fetchBlob: (url: string) => cachedFetch(url),
        mojangMappings: async () => versionManifest.downloads[`${minecraftJarSide}_mappings`],
    };
}

function loadMappings(version: VersionListEntry, versionManifest: VersionManifest, mapping: MappingId): Promise<LoadedMappings | null> {
    return getMappingSet(mapping).load(version, mappingContext(versionManifest));
}

async function fetchMinecraftJarBlob(download: VersionDownload, onProgress: (percent: number) => void): Promise<Blob> {
    return minecraftJarSide === 'server' ? fetchServerJar(download, onProgress) : cachedFetch(download.url, onProgress);
}

async function prepareMinecraftJarBlob(
    version: VersionListEntry,
    versionManifest: VersionManifest,
    download: VersionDownload,
    mapping: MappingId,
): Promise<{ blob: Blob, remapped: boolean; mappingsIdentity?: string }> {
    const onProgress = (percent: number) => {
        setLoadProgress({ version: version.id, mapping, stage: "downloading", percent });
    };

    const downloadJar = () => step("下载 JAR", () => fetchMinecraftJarBlob(download, onProgress));
    if (mapping === "none") {
        return { blob: await downloadJar(), remapped: false };
    }

    // The identity comes from availability lists and the version manifest, so a jar remapped before
    // is found without downloading the mappings or the jar.
    const mappingSet = getMappingSet(mapping);
    const mappingLabel = mappingSet.label;
    const identity = await step(`加载 ${mappingLabel} 映射`, () => mappingSet.identify(version, mappingContext(versionManifest)));
    if (identity === null) {
        return { blob: await downloadJar(), remapped: false };
    }

    const cache = await openJarCache();
    const cachedRemapped = await readCachedBlob(cache, getRemappedJarCacheKey(version.id, download, mapping, identity));
    if (cachedRemapped) {
        return { blob: cachedRemapped, remapped: true, mappingsIdentity: identity };
    }

    // Mappings and jar download at the same time.
    const mappingsPromise = step(`加载 ${mappingLabel} 映射`, () => loadMappings(version, versionManifest, mapping));
    const jarPromise = downloadJar();
    // Whichever fails first is reported; keep the other from surfacing as an unhandled rejection.
    mappingsPromise.catch(() => undefined);
    jarPromise.catch(() => undefined);
    const [mappings, rawBlob] = await Promise.all([mappingsPromise, jarPromise]);
    if (!mappings) {
        return { blob: rawBlob, remapped: false };
    }
    if (mappings.identity !== identity) {
        console.warn(`${mappingLabel} identity changed while loading: ${identity} -> ${mappings.identity}`);
    }

    setLoadProgress({ version: version.id, mapping, stage: "waiting", percent: 0 });
    const blob = await remapLock.run(() => {
        setLoadProgress({ version: version.id, mapping, stage: "remapping", percent: 0 });
        return step("重映射", () => remapMinecraftJar(version.id, rawBlob, mappings, percent => {
            setLoadProgress({ version: version.id, mapping, stage: "remapping", percent });
        }, {
            reuseDecompressedClasses: reuseDecompressedClasses.value,
            compress: compressRemappedJars.value,
        }));
    });

    await writeCachedBlob(cache, getRemappedJarCacheKey(version.id, download, mapping, mappings.identity), blob);

    return { blob, remapped: true, mappingsIdentity: mappings.identity };
}

/** Asks the browser not to evict the jar caches under storage pressure (Settings → 性能). */
persistStorage.observable.pipe(filter(enabled => enabled)).subscribe(() => {
    void navigator.storage?.persist?.().then(granted => {
        if (!granted) console.warn("Persistent storage was not granted");
    }).catch(error => console.warn("Failed to request persistent storage", error));
});
