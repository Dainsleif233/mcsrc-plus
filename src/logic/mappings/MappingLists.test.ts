import { afterEach, describe, expect, it, vi } from "vitest";
import { clearMappingListCache, getMappingSet } from "./MappingSets";

const YARN_META_URL = "https://meta.fabricmc.net/v2/versions/yarn";
const version = (id: string) => ({ id, type: "release", releaseTime: "2020-01-01T00:00:00+00:00" });

/** A Cache API stand-in keyed by URL. */
function fakeCaches(entries: Record<string, string>) {
    const store = new Map(Object.entries(entries));
    const cache = {
        match: async (url: string) => store.has(url) ? new Response(store.get(url)) : undefined,
        put: async (url: string, response: Response) => { store.set(url, await response.text()); },
    };
    return { store, caches: { open: async () => cache } };
}

const builds = (...gameVersions: string[]) => JSON.stringify(gameVersions.map((gameVersion, i) => ({
    gameVersion, version: `${gameVersion}+build.${i + 1}`, build: i + 1,
})));

describe("availability lists", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        clearMappingListCache();
    });

    it("answers from the stored list and refreshes it in the background", async () => {
        const { store, caches } = fakeCaches({ [YARN_META_URL]: builds("1.16.5") });
        let release!: () => void;
        const fetched = new Promise<void>(resolve => { release = resolve; });
        const fetch = vi.fn(async () => {
            await fetched;
            return new Response(builds("1.16.5", "1.17"));
        });
        vi.stubGlobal("caches", caches);
        vi.stubGlobal("fetch", fetch);

        // The network is still pending, the stored list answers.
        expect(await getMappingSet("yarn").identify(version("1.16.5"), { side: "client" })).toBe("1.16.5+build.1");
        expect(fetch).toHaveBeenCalledTimes(1);

        release();
        await vi.waitFor(() => expect(store.get(YARN_META_URL)).toContain("1.17"));
    });

    it("looks in the fresh list when the stored one lacks the version", async () => {
        const { caches } = fakeCaches({ [YARN_META_URL]: builds("1.16.5") });
        vi.stubGlobal("caches", caches);
        vi.stubGlobal("fetch", vi.fn(async () => new Response(builds("1.16.5", "1.17"))));

        expect(await getMappingSet("yarn").isAvailable(version("1.17"))).toBe(true);
        expect(await getMappingSet("yarn").identify(version("1.17"), { side: "client" })).toBe("1.17+build.2");
    });

    it("downloads the list when nothing is stored", async () => {
        const { store, caches } = fakeCaches({});
        vi.stubGlobal("caches", caches);
        vi.stubGlobal("fetch", vi.fn(async () => new Response(builds("1.16.5"))));

        expect(await getMappingSet("yarn").isAvailable(version("1.16.5"))).toBe(true);
        expect(await getMappingSet("yarn").isAvailable(version("1.17"))).toBe(false);
        expect(store.get(YARN_META_URL)).toContain("1.16.5");
    });
});
