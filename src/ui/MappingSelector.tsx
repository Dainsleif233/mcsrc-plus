import { Select, Tooltip } from "antd";
import type { SelectProps } from "antd";
import { useEffect, useMemo, useState } from "react";
import type { BehaviorSubject, Observable } from "rxjs";
import { minecraftVersions, type VersionListEntry } from "../logic/MinecraftApi";
import { preferredMapping } from "../logic/Settings";
import type { MappingRequest } from "../logic/State";
import { getAvailableMappings, getMappingSet, isMappingId, mappingLabel, type MappingId } from "../logic/mappings/MappingSets";
import { useObservable } from "../utils/UseObservable";

interface MappingSelectorProps {
    selectedVersion: BehaviorSubject<string | null>;
    selectedMapping: BehaviorSubject<MappingRequest>;
    versions?: Observable<VersionListEntry[]>;
    size?: SelectProps["size"];
    disabled?: boolean;
    minWidth?: number;
    /** Fill the available width. */
    block?: boolean;
}

/** Picks the mapping set for the selected version, from the sets that have mappings for it. */
function MappingSelector({
    selectedVersion,
    selectedMapping,
    versions: versionsSource = minecraftVersions,
    size,
    disabled = false,
    minWidth = 96,
    block = false,
}: MappingSelectorProps) {
    const versions = useObservable(versionsSource);
    const versionId = useObservable(selectedVersion);
    const mapping = useObservable(selectedMapping);
    const version = useMemo(() => versions?.find(v => v.id === versionId), [versions, versionId]);
    const [available, setAvailable] = useState<{ versionId: string; mappings: MappingId[] } | null>(null);

    useEffect(() => {
        if (!version) return;
        let cancelled = false;
        getAvailableMappings(version).then(mappings => {
            if (!cancelled) setAvailable({ versionId: version.id, mappings });
        }).catch(error => console.error(`Failed to list mappings for ${version.id}`, error));
        return () => {
            cancelled = true;
        };
    }, [version]);

    const availableMappings = version && available?.versionId === version.id ? available.mappings : null;
    const loading = availableMappings === null;
    const current = isMappingId(mapping) ? mapping : undefined;
    const options = (availableMappings ?? (current ? [current] : [])).map(id => ({
        value: id,
        label: mappingLabel(id, version),
        title: getMappingSet(id).description,
    }));

    return (
        <Tooltip title={current ? getMappingSet(current).description : "Mapping set"} placement="bottom">
            <Select<MappingId>
                aria-label="Mapping set"
                size={size}
                disabled={disabled}
                loading={loading}
                value={current}
                placeholder="Mappings"
                options={options}
                popupMatchSelectWidth={false}
                style={block ? { width: "100%" } : { minWidth }}
                onChange={id => {
                    console.log(`Selected mappings: ${id}`);
                    preferredMapping.value = id;
                    selectedMapping.next(id);
                }}
            />
        </Tooltip>
    );
}

export default MappingSelector;
