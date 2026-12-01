/**
 * Registry of the mapping sets that can be used to deobfuscate a Minecraft version.
 *
 * Every mapping file is fetched client-side from its original host; nothing is redistributed.
 * Each set turns its download into plain mapping text in one of the formats understood by
 * `ClassFileRemapper` on the Java side (proguard, tiny1, tsrg, srg) plus the namespace that
 * matches the names in the Minecraft jar (source) and the namespace to remap to (target).
 *
 * This module has no DOM dependencies so it can be exercised from Node (see MappingSets.smoke.test.ts).
 */
import { readBlob } from "@katana-project/zip";

export type MappingId = "none" | "mojmap" | "yarn" | "feather" | "legacy-yarn" | "mcp" | "srg";
export type MappingFormat = "proguard" | "tiny1" | "tsrg" | "srg";
export type JarSide = "client" | "server";

/** The subset of a launcher version entry that the mapping sets need. */
export interface MappingVersion {
    id: string;
    type: string;
    releaseTime: string;
}

export interface MojangMappingsDownload {
    url: string;
    sha1?: string;
}

export interface MappingLoadContext {
    side: JarSide;
    /** Fetch a URL as a blob. Defaults to a fetch that is cached in the Cache API when available. */
    fetchBlob?: (url: string) => Promise<Blob>;
    /** The Mojang mappings download for this version and side, from the version manifest (mojmap, and SRG class names on 1.17+). */
    mojangMappings?: () => Promise<MojangMappingsDownload | undefined>;
}

export interface LoadedMappings {
    mappingId: MappingId;
    /** Plain-text mappings for the Java remapper. */
    blob: Blob;
    format: MappingFormat;
    sourceNamespace: string;
    targetNamespace: string;
    /** Identifies the exact mapping file(s) used, part of the remapped jar cache key. */
    identity: string;
}

export interface MappingSet {
    id: MappingId;
    label: string;
    description: string;
    /** Whether this set has mappings for the version. May lazily download availability lists. */
    isAvailable(version: MappingVersion): Promise<boolean>;
    /**
     * The identity load() would report, worked out from availability lists and the version manifest
     * alone (no mapping download), so a cached remapped jar can be found before anything is fetched.
     * Resolves to null for the "none" set.
     */
    identify(version: MappingVersion, context: MappingLoadContext): Promise<string | null>;
    /** Downloads and prepares the mappings; resolves to null for the "none" set. */
    load(version: MappingVersion, context: MappingLoadContext): Promise<LoadedMappings | null>;
}

/** Default preference order when a version supports several mapping sets. */
export const MAPPING_PRIORITY: readonly MappingId[] = ["mojmap", "yarn", "feather", "legacy-yarn", "mcp", "srg", "none"];
export const MAPPING_IDS: readonly MappingId[] = ["none", "mojmap", "yarn", "feather", "legacy-yarn", "mcp", "srg"];

export function isMappingId(value: unknown): value is MappingId {
    return typeof value === "string" && (MAPPING_IDS as readonly string[]).includes(value);
}

const YARN_META_URL = "https://meta.fabricmc.net/v2/versions/yarn";
const YARN_MAVEN_URL = "https://maven.fabricmc.net/net/fabricmc/yarn";
const FEATHER_META_URL = "https://meta.ornithemc.net/v3/versions/gen2/feather";
const FEATHER_MAVEN_URL = "https://maven.ornithemc.net/releases/net/ornithemc/feather-gen2";
const LEGACY_YARN_META_URL = "https://meta.legacyfabric.net/v2/versions/yarn";
// maven.legacyfabric.net redirects without CORS headers, the repo host serves the files directly.
const LEGACY_YARN_MAVEN_URL = "https://repo.legacyfabric.net/legacyfabric/net/legacyfabric/yarn";
const FORGE_MCP_MAVEN_URL = "https://maven.minecraftforge.net/de/oceanlabs/mcp";

// ---------------------------------------------------------------------------------------------
// Version helpers

export function isUnobfuscatedVersion(version: MappingVersion): boolean {
    // Not present in the official manifest, but used by entries in experimental_versions.json
    if (version.type === "unobfuscated") return true;
    // Any version released after 2025-12-16 is unobfuscated (starting from 26.1-snapshot-1)
    if (new Date(version.releaseTime) >= new Date("2025-12-16")) return true;
    if (version.id === "c0.0.13a" || version.id === "c0.0.11a") return true;
    if (version.id.startsWith("rd-")) return true;
    return false;
}

export function hasMojangMappings(version: MappingVersion): boolean {
    if (isUnobfuscatedVersion(version)) return false;
    // Released after the first snapshot with official mappings, but its mappings were never published.
    if (version.id === "1.14_combat-3") return false;
    // Versions starting from 19w36a (released on 2019-09-04) have official mappings available
    if (new Date(version.releaseTime) >= new Date("2019-09-04")) return true;
    // Official mappings were backported to 1.14.4
    return version.id === "1.14.4";
}

/**
 * Converts a Mojang launcher version id to the id used by Ornithe (and Legacy Fabric) metadata.
 * Mojang: "1.14 Pre-Release 1", Ornithe: "1.14-pre1"; Mojang "1.0", Ornithe "1.0.0".
 */
export function toOrnitheVersionId(mojangId: string): string {
    const preRelease = mojangId.match(/^(.+) Pre-Release (\d+)$/);
    if (preRelease) return `${preRelease[1]}-pre${preRelease[2]}`;
    if (mojangId === "1.0") return "1.0.0";
    return ORNITHE_ALIASES[mojangId] ?? mojangId;
}

/**
 * Mojang ids that Ornithe names differently (Omniarchive ids). Matched by identical client jar SHA1
 * against https://ornithemc.net/mc-versions/version_manifest.json.
 */
const ORNITHE_ALIASES: Record<string, string> = {
    "b1.3b": "b1.3",              // e19cfb3a2043f185c44237ef05eac80e8ad2d8e7
    "a1.2.2a": "a1.2.2-1624",     // 7d9d85eaca9627d3a40e6d122182f2d22d39dbf9
    "a1.2.2b": "a1.2.2",          // 1c28c8431392641045b59e98a81877d7c94ff0ca
    "a1.2.1": "a1.2.1_01",        // e4226f9ba622634e3101681bc641eec7ee9e72fd
    "c0.30_01c": "c0.30-c-renew", // 54622801f5ef1bcc1549a842c5b04cb5d5583005
};

/** "1.16.5" -> "1.16", "1.7.10-pre4" -> "1.7"; null for snapshots like "18w49a". */
export function minorLine(mcVersion: string): string | null {
    const match = mcVersion.match(/^(\d+)\.(\d+)(?:\.\d+)?(?:-.*)?$/);
    return match ? `${match[1]}.${match[2]}` : null;
}

function compareVersionNumbers(a: string, b: string): number {
    const pa = a.split(/[.-]/).map(part => parseInt(part, 10) || 0);
    const pb = b.split(/[.-]/).map(part => parseInt(part, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
        if (diff !== 0) return diff;
    }
    return 0;
}

// ---------------------------------------------------------------------------------------------
// Fetch helpers

const MAPPINGS_CACHE_NAME = "mcsrc-mappings-v1";

/** Fetches an immutable artifact, using the Cache API when the environment has one. */
export async function defaultFetchBlob(url: string): Promise<Blob> {
    const cacheStorage = (globalThis as { caches?: CacheStorage }).caches;
    const cache = cacheStorage ? await cacheStorage.open(MAPPINGS_CACHE_NAME).catch(() => undefined) : undefined;
    try {
        const cached = await cache?.match(url);
        if (cached) {
            return await cached.blob();
        }
    } catch (error) {
        console.warn(`Dropping unreadable cache entry ${url}`, error);
        await cache?.delete(url).catch(() => undefined);
    }

    const response = await fetchOrDescribe(url);
    if (!response.ok) {
        throw new Error(`Failed to fetch ${url}: HTTP ${response.status}`);
    }

    const blob = await response.blob();
    try {
        await cache?.put(url, new Response(blob));
    } catch (error) {
        console.warn(`Failed to cache ${url}`, error);
    }
    return blob;
}

const listCache = new Map<string, Promise<unknown>>();

/** Availability lists are fetched once per session and shared by every caller. */
function memoized<T>(key: string, load: () => Promise<T>): Promise<T> {
    let promise = listCache.get(key) as Promise<T> | undefined;
    if (!promise) {
        promise = load();
        listCache.set(key, promise);
        // Allow a retry after a failed request
        promise.catch(() => listCache.delete(key));
    }
    return promise;
}

const METADATA_CACHE_NAME = "mcsrc-metadata-v1";
const freshTexts = new Map<string, Promise<string>>();

async function openMetadataCache(): Promise<Cache | undefined> {
    const cacheStorage = (globalThis as { caches?: CacheStorage }).caches;
    return cacheStorage ? cacheStorage.open(METADATA_CACHE_NAME).catch(() => undefined) : undefined;
}

/** Downloads a list once per session and stores it for the next one. */
function fetchFreshText(url: string): Promise<string> {
    let promise = freshTexts.get(url);
    if (!promise) {
        promise = (async () => {
            const text = await fetchText(url);
            const cache = await openMetadataCache();
            await cache?.put(url, new Response(text)).catch(() => undefined);
            return text;
        })();
        freshTexts.set(url, promise);
        promise.catch(() => freshTexts.delete(url));
    }
    return promise;
}

/**
 * A list (maven-metadata.xml, meta builds) as stored by the previous session, refreshed in the
 * background; the network copy when nothing is stored. Callers that miss an entry in a stored list
 * look again in the fresh copy (see lookupList), so a newly published version is never missed.
 */
async function storedOrFreshText(url: string): Promise<{ text: string; stale: boolean }> {
    const cache = await openMetadataCache();
    const stored = await cache?.match(url).then(response => response?.text()).catch(() => undefined);
    if (stored !== undefined) {
        fetchFreshText(url).catch(error => console.warn(`Failed to refresh ${url}`, error));
        return { text: stored, stale: true };
    }
    return { text: await fetchFreshText(url), stale: false };
}

interface ListSource<T> {
    stored: () => Promise<{ value: T; stale: boolean }>;
    fresh: () => Promise<T>;
}

function cachedList<T>(key: string, url: string, parse: (text: string) => T): ListSource<T> {
    return {
        stored: () => memoized(`stored:${key}`, async () => {
            const { text, stale } = await storedOrFreshText(url);
            return { value: parse(text), stale };
        }),
        fresh: () => memoized(`fresh:${key}`, async () => parse(await fetchFreshText(url))),
    };
}

/** Looks an entry up in the stored list, and in the fresh one when the stored list lacks it. */
async function lookupList<T, R>(source: ListSource<T>, find: (list: T) => R | null | undefined): Promise<R | undefined> {
    const { value, stale } = await source.stored();
    const found = find(value);
    if (found != null || !stale) return found ?? undefined;
    return find(await source.fresh()) ?? undefined;
}

/** Only used by tests. */
export function clearMappingListCache() {
    listCache.clear();
    freshTexts.clear();
}

/** fetch(), but a network failure ("Failed to fetch") says which address could not be reached. */
async function fetchOrDescribe(url: string): Promise<Response> {
    try {
        return await fetch(url);
    } catch (error) {
        throw new Error(`无法连接 ${url}（${error instanceof Error ? error.message : String(error)}）`, { cause: error });
    }
}

async function fetchText(url: string): Promise<string> {
    const response = await fetchOrDescribe(url);
    if (!response.ok) {
        throw new Error(`Failed to fetch ${url}: HTTP ${response.status}`);
    }
    return response.text();
}

export async function gunzip(blob: Blob): Promise<Blob> {
    const stream = blob.stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).blob();
}

export async function readZipEntry(blob: Blob, name: string): Promise<Blob> {
    const zip = await readBlob(blob);
    const entry = zip.entries.find(e => e.name === name);
    if (!entry) {
        throw new Error(`Missing ${name} in archive`);
    }
    return entry.blob();
}

async function readZipEntryText(blob: Blob, name: string): Promise<string> {
    return (await readZipEntry(blob, name)).text();
}

/** Parses the <version> entries out of a maven-metadata.xml. */
export function parseMavenMetadataVersions(xml: string): string[] {
    return Array.from(xml.matchAll(/<version>([^<]+)<\/version>/g), match => match[1].trim());
}

function mavenVersions(artifactUrl: string): ListSource<string[]> {
    const url = `${artifactUrl}/maven-metadata.xml`;
    return cachedList(url, url, parseMavenMetadataVersions);
}

// ---------------------------------------------------------------------------------------------
// Fabric-meta style lists (yarn, feather, legacy yarn): highest build per game version

interface MetaBuild {
    gameVersion: string;
    version: string;
    build: number;
}

export function latestBuildsByGameVersion(builds: MetaBuild[]): Map<string, string> {
    const best = new Map<string, MetaBuild>();
    for (const build of builds) {
        const current = best.get(build.gameVersion);
        if (!current || build.build > current.build) {
            best.set(build.gameVersion, build);
        }
    }
    return new Map(Array.from(best, ([gameVersion, build]) => [gameVersion, build.version]));
}

function metaBuilds(url: string): ListSource<Map<string, string>> {
    return cachedList(url, url, text => latestBuildsByGameVersion(JSON.parse(text) as MetaBuild[]));
}

/** Reads the namespaces from the header of a Tiny v1 file ("v1\tofficial\tintermediary\tnamed"). */
export async function readTinyNamespaces(blob: Blob): Promise<string[]> {
    const head = await blob.slice(0, 4096).text();
    const header = head.split(/\r?\n/, 1)[0];
    const parts = header.split("\t");
    if (parts[0] !== "v1") {
        throw new Error(`Expected a Tiny v1 header, got: ${header.slice(0, 80)}`);
    }
    return parts.slice(1);
}

function officialNamespace(namespaces: string[], side: JarSide): string {
    const sided = side === "server" ? "serverOfficial" : "clientOfficial";
    if (namespaces.includes(sided)) return sided;
    if (namespaces.includes("official")) return "official";
    throw new Error(`No official namespace in mappings (${namespaces.join(", ")})`);
}

// ---------------------------------------------------------------------------------------------
// Forge / MCP (SRG ids + MCP CSV names)

export interface SrgSource {
    kind: "mcp_config" | "mcp";
    /** Maven version of the artifact. */
    version: string;
}

/** MCPConfig maven versions that represent a Minecraft version (no timestamped re-releases, no 26.x). */
export function filterMcpConfigVersions(versions: string[]): string[] {
    return versions.filter(v => !/-\d{8}\.\d{6}$/.test(v) && !/-\d{4}\.\d{2}\.\d{2}\.\d{2}\.\d{2}\.\d{2}$/.test(v) && !/^2\d\./.test(v));
}

/** Legacy MCP srg zips; "1.7.10-fixed" is not a Minecraft version id. */
export function filterLegacyMcpVersions(versions: string[]): string[] {
    return versions.filter(v => !v.endsWith("-fixed"));
}

function buildSrgSources(config: string[], legacy: string[]): Map<string, SrgSource> {
        const sources = new Map<string, SrgSource>();
        for (const v of filterMcpConfigVersions(config)) {
            sources.set(v, { kind: "mcp_config", version: v });
        }
        // The original MCP srg files are what Forge used up to 1.12.2, prefer them over MCPConfig's port.
        for (const v of filterLegacyMcpVersions(legacy)) {
            sources.set(v, { kind: "mcp", version: v });
        }
        return sources;
}

function combinedList<A, B, T>(key: string, a: ListSource<A>, b: ListSource<B>, combine: (a: A, b: B) => T): ListSource<T> {
    return {
        stored: () => memoized(`stored:${key}`, async () => {
            const [x, y] = await Promise.all([a.stored(), b.stored()]);
            return { value: combine(x.value, y.value), stale: x.stale || y.stale };
        }),
        fresh: () => memoized(`fresh:${key}`, async () => {
            const [x, y] = await Promise.all([a.fresh(), b.fresh()]);
            return combine(x, y);
        }),
    };
}

const srgSources = combinedList("srg-sources",
    mavenVersions(`${FORGE_MCP_MAVEN_URL}/mcp_config`),
    mavenVersions(`${FORGE_MCP_MAVEN_URL}/mcp`),
    buildSrgSources);

export interface McpNamesSource {
    channel: "stable" | "snapshot";
    /** Maven version, e.g. "39-1.12" or "20210309-1.16" */
    version: string;
    mcVersion: string;
}

export function parseMcpStableVersion(version: string): McpNamesSource | null {
    const match = version.match(/^(\d+)-(\d.*)$/);
    return match ? { channel: "stable", version, mcVersion: match[2] } : null;
}

export function parseMcpSnapshotVersion(version: string): McpNamesSource | null {
    const match = version.match(/^(\d{8})(?:-\d+)?-(\d.*)$/);
    return match ? { channel: "snapshot", version, mcVersion: match[2] } : null;
}

function stableBuild(source: McpNamesSource): number {
    return parseInt(source.version, 10);
}

function snapshotDate(source: McpNamesSource): string {
    // yyyymmdd prefix
    return source.version.slice(0, 8);
}

/**
 * Picks the MCP names (CSV) export for a Minecraft version:
 * 1. a stable export for exactly that version (highest build), else
 * 2. the newest snapshot export for exactly that version, else
 * 3. within the same minor line (e.g. 1.12 for 1.12.2, 1.16 for 1.16.5): the stable export for the
 *    highest Minecraft version, else the newest snapshot of the highest Minecraft version.
 * MCP names are keyed by SRG ids, which are stable within a minor line, so (3) is a close match.
 */
export function pickMcpNames(mcVersion: string, stable: McpNamesSource[], snapshots: McpNamesSource[]): McpNamesSource | null {
    const newestStable = (list: McpNamesSource[]) => list.reduce<McpNamesSource | null>((best, s) =>
        !best || compareVersionNumbers(s.mcVersion, best.mcVersion) > 0
            || (s.mcVersion === best.mcVersion && stableBuild(s) > stableBuild(best)) ? s : best, null);
    const newestSnapshot = (list: McpNamesSource[]) => list.reduce<McpNamesSource | null>((best, s) =>
        !best || compareVersionNumbers(s.mcVersion, best.mcVersion) > 0
            || (s.mcVersion === best.mcVersion && snapshotDate(s) > snapshotDate(best)) ? s : best, null);

    const exactStable = newestStable(stable.filter(s => s.mcVersion === mcVersion));
    if (exactStable) return exactStable;
    const exactSnapshot = newestSnapshot(snapshots.filter(s => s.mcVersion === mcVersion));
    if (exactSnapshot) return exactSnapshot;

    const line = minorLine(mcVersion);
    if (!line) return null;
    return newestStable(stable.filter(s => minorLine(s.mcVersion) === line))
        ?? newestSnapshot(snapshots.filter(s => minorLine(s.mcVersion) === line));
}

const mcpNamesSources = combinedList("mcp-names-sources",
    mavenVersions(`${FORGE_MCP_MAVEN_URL}/mcp_stable`),
    mavenVersions(`${FORGE_MCP_MAVEN_URL}/mcp_snapshot`),
    (stable, snapshots) => ({
        stable: stable.map(parseMcpStableVersion).filter(s => s !== null),
        snapshots: snapshots.map(parseMcpSnapshotVersion).filter(s => s !== null),
    }));

async function findMcpNames(mcVersion: string): Promise<McpNamesSource | null> {
    return (await lookupList(mcpNamesSources, ({ stable, snapshots }) => pickMcpNames(mcVersion, stable, snapshots))) ?? null;
}

interface SrgFile {
    text: string;
    format: "tsrg" | "srg";
    identity: string;
}

function srgFileIdentity(source: SrgSource): string {
    return source.kind === "mcp_config" ? `mcp_config-${source.version}` : `mcp-${source.version}-srg`;
}

async function loadSrgFile(source: SrgSource, fetchBlob: (url: string) => Promise<Blob>): Promise<SrgFile> {
    const v = encodeURIComponent(source.version);
    if (source.kind === "mcp_config") {
        const zip = await fetchBlob(`${FORGE_MCP_MAVEN_URL}/mcp_config/${v}/mcp_config-${v}.zip`);
        return { text: await readZipEntryText(zip, "config/joined.tsrg"), format: "tsrg", identity: srgFileIdentity(source) };
    }

    const zip = await fetchBlob(`${FORGE_MCP_MAVEN_URL}/mcp/${v}/mcp-${v}-srg.zip`);
    return { text: await readZipEntryText(zip, "joined.srg"), format: "srg", identity: srgFileIdentity(source) };
}

/** Minimal CSV parser for MCP exports (quoted fields may contain commas, quotes and newlines). */
export function parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = "";
    let quoted = false;

    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i++;
                } else {
                    quoted = false;
                }
            } else {
                field += c;
            }
        } else if (c === '"') {
            quoted = true;
        } else if (c === ",") {
            row.push(field);
            field = "";
        } else if (c === "\n" || c === "\r") {
            if (c === "\r" && text[i + 1] === "\n") i++;
            row.push(field);
            rows.push(row);
            row = [];
            field = "";
        } else {
            field += c;
        }
    }

    if (field.length > 0 || row.length > 0) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}

/** Reads searge -> name from an MCP fields.csv / methods.csv. */
export function parseMcpCsv(text: string): Map<string, string> {
    const names = new Map<string, string>();
    const rows = parseCsv(text);
    const header = rows[0] ?? [];
    const searge = header.indexOf("searge");
    const name = header.indexOf("name");
    if (searge < 0 || name < 0) {
        throw new Error("Unexpected MCP csv header: " + header.join(","));
    }
    for (const row of rows.slice(1)) {
        if (row[searge] && row[name]) {
            names.set(row[searge], row[name]);
        }
    }
    return names;
}

const SRG_MEMBER_PATTERN = /\b(?:func|field)_\d+_[A-Za-z]+_?/g;

/** Replaces SRG member ids (func_1234_a, field_5678_b) in a SRG/TSRG file with MCP names. */
export function applyMcpNames(srgText: string, names: Map<string, string>): string {
    return srgText.replace(SRG_MEMBER_PATTERN, id => names.get(id) ?? id);
}

// ---------------------------------------------------------------------------------------------
// Mapping sets

const noneSet: MappingSet = {
    id: "none",
    label: "无映射",
    description: "JAR 中的原始名称（除非该版本发布时未混淆，否则为混淆名称）",
    isAvailable: async () => true,
    identify: async () => null,
    load: async () => null,
};

const mojmapSet: MappingSet = {
    id: "mojmap",
    label: "Mojang",
    description: "Mojang 官方映射（ProGuard），从 Mojang 下载",
    isAvailable: async version => hasMojangMappings(version),
    async identify(version, context) {
        const download = await context.mojangMappings?.();
        if (!download) {
            throw new Error(`No ${context.side} Mojang mappings for ${version.id}`);
        }
        return download.sha1 ?? download.url;
    },
    async load(version, context) {
        const download = await context.mojangMappings?.();
        if (!download) {
            throw new Error(`No ${context.side} Mojang mappings for ${version.id}`);
        }
        const fetchBlob = context.fetchBlob ?? defaultFetchBlob;
        return {
            mappingId: "mojmap",
            blob: await fetchBlob(download.url),
            format: "proguard",
            sourceNamespace: "official",
            targetNamespace: "named",
            identity: download.sha1 ?? download.url,
        };
    },
};

function tinyMetaSet(options: {
    id: MappingId;
    label: string;
    description: string;
    metaUrl: string;
    gameVersion: (version: MappingVersion) => string;
    download: (mavenVersion: string, fetchBlob: (url: string) => Promise<Blob>) => Promise<Blob>;
}): MappingSet {
    const findBuild = async (version: MappingVersion) => {
        if (isUnobfuscatedVersion(version)) return undefined;
        const gameVersion = options.gameVersion(version);
        return lookupList(metaBuilds(options.metaUrl), builds => builds.get(gameVersion));
    };

    return {
        id: options.id,
        label: options.label,
        description: options.description,
        isAvailable: async version => (await findBuild(version)) !== undefined,
        async identify(version) {
            const build = await findBuild(version);
            if (!build) {
                throw new Error(`No ${options.label} mappings for ${version.id}`);
            }
            return build;
        },
        async load(version, context) {
            const build = await findBuild(version);
            if (!build) {
                throw new Error(`No ${options.label} mappings for ${version.id}`);
            }
            const blob = await options.download(build, context.fetchBlob ?? defaultFetchBlob);
            const namespaces = await readTinyNamespaces(blob);
            if (!namespaces.includes("named")) {
                throw new Error(`${options.label} mappings for ${version.id} have no named namespace`);
            }
            return {
                mappingId: options.id,
                blob,
                format: "tiny1",
                sourceNamespace: officialNamespace(namespaces, context.side),
                targetNamespace: "named",
                identity: build,
            };
        },
    };
}

const yarnSet = tinyMetaSet({
    id: "yarn",
    label: "Yarn",
    description: "FabricMC Yarn（CC0），来自 maven.fabricmc.net",
    metaUrl: YARN_META_URL,
    gameVersion: version => version.id,
    async download(build, fetchBlob) {
        const v = encodeURIComponent(build);
        return gunzip(await fetchBlob(`${YARN_MAVEN_URL}/${v}/yarn-${v}-tiny.gz`));
    },
});

const featherSet = tinyMetaSet({
    id: "feather",
    label: "Feather",
    description: "Ornithe Feather gen2（CC0），来自 maven.ornithemc.net",
    metaUrl: FEATHER_META_URL,
    gameVersion: version => toOrnitheVersionId(version.id),
    async download(build, fetchBlob) {
        const v = encodeURIComponent(build);
        const jar = await fetchBlob(`${FEATHER_MAVEN_URL}/${v}/feather-gen2-${v}.jar`);
        return readZipEntry(jar, "mappings/mappings.tiny");
    },
});

const legacyYarnSet = tinyMetaSet({
    id: "legacy-yarn",
    label: "Legacy Yarn",
    description: "Legacy Fabric Yarn（CC0），来自 repo.legacyfabric.net",
    metaUrl: LEGACY_YARN_META_URL,
    gameVersion: version => toOrnitheVersionId(version.id),
    async download(build, fetchBlob) {
        const v = encodeURIComponent(build);
        return gunzip(await fetchBlob(`${LEGACY_YARN_MAVEN_URL}/${v}/yarn-${v}-tiny.gz`));
    },
});

/** Reads obfuscated -> named class names from a Mojang (ProGuard) mappings file, in internal (slash) form. */
export function parseProguardClassNames(text: string): Map<string, string> {
    const classes = new Map<string, string>();
    for (const line of text.split("\n")) {
        const match = line.match(/^(\S+) -> (\S+):\s*$/);
        if (match) classes.set(match[2].replaceAll(".", "/"), match[1].replaceAll(".", "/"));
    }
    return classes;
}

const TSRG2_SRG_CLASS_LINE = /^(\S+) net\/minecraft\/src\/C_\d+_[^ \t\r\n]*(?=[ \t\r]|$)/gm;

/**
 * MCPConfig 1.17+ only gives classes numeric ids (net/minecraft/src/C_1234_). Forge's runtime names
 * use the Mojang class names with SRG member names, so do the same where Mojang mappings exist.
 */
export function applyMojangClassNames(tsrgText: string, classes: Map<string, string>): string {
    return tsrgText.replace(TSRG2_SRG_CLASS_LINE, (line, obf: string) => {
        const named = classes.get(obf);
        return named ? `${obf} ${named}` : line;
    });
}

async function findSrgSource(version: MappingVersion): Promise<SrgSource | undefined> {
    if (isUnobfuscatedVersion(version)) return undefined;
    return lookupList(srgSources, sources => sources.get(version.id));
}

/** MCPConfig sets get Mojang class names where Mojang mappings exist (see applyMojangClassNames). */
async function srgIdentity(source: SrgSource, context: MappingLoadContext): Promise<{ identity: string; mojang?: MojangMappingsDownload }> {
    const identity = srgFileIdentity(source);
    if (source.kind !== "mcp_config") return { identity };
    const mojang = await context.mojangMappings?.();
    return mojang ? { identity: `${identity}+mojang-classes-${mojang.sha1 ?? mojang.url}`, mojang } : { identity };
}

const srgSet: MappingSet = {
    id: "srg",
    label: "SRG",
    description: "Forge SRG ID（MCP / MCPConfig，Forge Development LLC），来自 maven.minecraftforge.net；1.17+ 的类名与 Forge 运行时一致，取自 Mojang 映射",
    isAvailable: async version => (await findSrgSource(version)) !== undefined,
    async identify(version, context) {
        const source = await findSrgSource(version);
        if (!source) {
            throw new Error(`No SRG mappings for ${version.id}`);
        }
        return (await srgIdentity(source, context)).identity;
    },
    async load(version, context) {
        const source = await findSrgSource(version);
        if (!source) {
            throw new Error(`No SRG mappings for ${version.id}`);
        }
        const fetchBlob = context.fetchBlob ?? defaultFetchBlob;
        const [file, { identity, mojang }] = await Promise.all([loadSrgFile(source, fetchBlob), srgIdentity(source, context)]);
        let text = file.text;
        TSRG2_SRG_CLASS_LINE.lastIndex = 0;
        if (mojang && TSRG2_SRG_CLASS_LINE.test(text)) {
            text = applyMojangClassNames(text, parseProguardClassNames(await (await fetchBlob(mojang.url)).text()));
        }
        return {
            mappingId: "srg",
            blob: new Blob([text], { type: "text/plain" }),
            format: file.format,
            sourceNamespace: "obf",
            targetNamespace: "srg",
            identity,
        };
    },
};

async function findMcp(version: MappingVersion): Promise<{ srg: SrgSource; names: McpNamesSource } | undefined> {
    const srg = await findSrgSource(version);
    if (!srg) return undefined;
    const names = await findMcpNames(version.id);
    return names ? { srg, names } : undefined;
}

const mcpSet: MappingSet = {
    id: "mcp",
    label: "MCP",
    description: "基于 SRG 的 Mod Coder Pack 名称（类保留 SRG 名称），来自 maven.minecraftforge.net",
    isAvailable: async version => (await findMcp(version)) !== undefined,
    async identify(version) {
        const source = await findMcp(version);
        if (!source) {
            throw new Error(`No MCP mappings for ${version.id}`);
        }
        const channel = source.names.channel === "stable" ? "mcp_stable" : "mcp_snapshot";
        return `${srgFileIdentity(source.srg)}+${channel}-${source.names.version}`;
    },
    async load(version, context) {
        const source = await findMcp(version);
        if (!source) {
            throw new Error(`No MCP mappings for ${version.id}`);
        }
        const fetchBlob = context.fetchBlob ?? defaultFetchBlob;
        const channel = source.names.channel === "stable" ? "mcp_stable" : "mcp_snapshot";
        const v = encodeURIComponent(source.names.version);
        const [file, csvZip] = await Promise.all([
            loadSrgFile(source.srg, fetchBlob),
            fetchBlob(`${FORGE_MCP_MAVEN_URL}/${channel}/${v}/${channel}-${v}.zip`),
        ]);
        const names = new Map<string, string>([
            ...parseMcpCsv(await readZipEntryText(csvZip, "fields.csv")),
            ...parseMcpCsv(await readZipEntryText(csvZip, "methods.csv")),
        ]);
        return {
            mappingId: "mcp",
            blob: new Blob([applyMcpNames(file.text, names)], { type: "text/plain" }),
            format: file.format,
            sourceNamespace: "obf",
            targetNamespace: "srg",
            identity: `${file.identity}+${channel}-${source.names.version}`,
        };
    },
};

export const MAPPING_SETS: Readonly<Record<MappingId, MappingSet>> = {
    "none": noneSet,
    "mojmap": mojmapSet,
    "yarn": yarnSet,
    "feather": featherSet,
    "legacy-yarn": legacyYarnSet,
    "mcp": mcpSet,
    "srg": srgSet,
};

export function getMappingSet(id: MappingId): MappingSet {
    return MAPPING_SETS[id];
}

/** Human readable label; "none" reads "Unobfuscated" for versions that shipped without obfuscation. */
export function mappingLabel(id: MappingId, version?: MappingVersion | null): string {
    if (id === "none") {
        return version && isUnobfuscatedVersion(version) ? "未混淆" : "无映射（混淆）";
    }
    return MAPPING_SETS[id].label;
}

/** Available mapping sets for a version, in priority order. Lists that fail to load count as unavailable. */
export async function getAvailableMappings(version: MappingVersion): Promise<MappingId[]> {
    if (isUnobfuscatedVersion(version)) {
        return ["none"];
    }

    const results = await Promise.all(MAPPING_PRIORITY.map(async id => {
        try {
            return await MAPPING_SETS[id].isAvailable(version) ? id : null;
        } catch (error) {
            console.warn(`Failed to check ${id} mappings for ${version.id}`, error);
            return null;
        }
    }));
    return results.filter(id => id !== null);
}

/**
 * Resolves which mapping set to use for a version.
 * - requested: an explicit choice (permalink, dropdown, history), used when available
 * - preferred: the user's last chosen mapping, used when the request is missing or unavailable
 * - otherwise the first available set in MAPPING_PRIORITY
 * Only checks as many sets as needed, so common cases don't download every availability list.
 */
export async function resolveMapping(
    version: MappingVersion,
    requested: MappingId | null | undefined,
    preferred?: MappingId | null,
): Promise<MappingId> {
    if (isUnobfuscatedVersion(version)) {
        return "none";
    }

    const check = async (id: MappingId | null | undefined) => {
        if (!id) return false;
        try {
            return await MAPPING_SETS[id].isAvailable(version);
        } catch (error) {
            console.warn(`Failed to check ${id} mappings for ${version.id}`, error);
            return false;
        }
    };

    if (await check(requested)) return requested!;
    if (await check(preferred)) return preferred!;
    for (const id of MAPPING_PRIORITY) {
        if (await check(id)) return id;
    }
    return "none";
}

// ---------------------------------------------------------------------------------------------
// Known versions (filled once the launcher version list is loaded) and permalink helpers

const knownVersions = new Map<string, MappingVersion>();

export function registerKnownVersions(versions: readonly MappingVersion[]) {
    for (const version of versions) {
        knownVersions.set(version.id, version);
    }
}

export function getKnownVersion(id: string): MappingVersion | undefined {
    return knownVersions.get(id);
}

/** The separator between a version and its mapping set in permalinks, e.g. "1.12.2@feather". */
export const MAPPING_SEPARATOR = "@";

/**
 * Formats a version for permalinks. The mapping is omitted when it is what links without a mapping
 * have always meant: Mojang mappings, or no mappings for unobfuscated versions.
 */
export function formatVersionWithMapping(versionId: string, mapping: MappingId | null | undefined): string {
    if (!mapping || mapping === "mojmap") return versionId;
    if (mapping === "none") {
        const version = getKnownVersion(versionId);
        if (version && isUnobfuscatedVersion(version)) return versionId;
    }
    return `${versionId}${MAPPING_SEPARATOR}${mapping}`;
}

/** Parses "1.12.2@feather" -> { version: "1.12.2", mapping: "feather" }; no/unknown suffix -> mapping undefined. */
export function parseVersionWithMapping(value: string): { version: string; mapping?: MappingId } {
    const index = value.lastIndexOf(MAPPING_SEPARATOR);
    if (index > 0) {
        const mapping = value.slice(index + 1);
        if (isMappingId(mapping)) {
            return { version: value.slice(0, index), mapping };
        }
    }
    return { version: value };
}
