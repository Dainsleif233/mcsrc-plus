import { Flex, Button, Tooltip } from "antd";
import { SwapOutlined } from "@ant-design/icons";
import { minecraftVersions } from "../../logic/MinecraftApi";
import VersionSelector from "../VersionSelector";
import { diffLeftSelectedMapping, diffLeftSelectedMinecraftVersion, selectedMapping, selectedMinecraftVersion, swapDiffSelectionSideIfPresent } from "../../logic/State";
import { useObservable } from "../../utils/UseObservable";
import VersionComparisonMenu from "../VersionComparisonMenu";

const DiffVersionSelection = () => {
    const versions = useObservable(minecraftVersions) ?? [];

    return (
        <Flex align="center" gap={8}>
            <VersionSelector selectedVersion={diffLeftSelectedMinecraftVersion} selectedMapping={diffLeftSelectedMapping} minWidth={96} />
            <Tooltip title="交换两侧（右键可选择常用对比）">
                <VersionComparisonMenu
                    versions={versions}
                    onSelect={({ left, right }) => {
                        diffLeftSelectedMapping.next(null);
                        selectedMapping.next(null);
                        diffLeftSelectedMinecraftVersion.next(left);
                        selectedMinecraftVersion.next(right);
                    }}
                >
                    <Button
                        aria-label="交换版本"
                        icon={<SwapOutlined />}
                        size="small"
                        onClick={() => {
                            const left = diffLeftSelectedMinecraftVersion.getValue();
                            const right = selectedMinecraftVersion.getValue();
                            const leftMapping = diffLeftSelectedMapping.getValue();
                            const rightMapping = selectedMapping.getValue();
                            diffLeftSelectedMapping.next(rightMapping);
                            selectedMapping.next(leftMapping);
                            diffLeftSelectedMinecraftVersion.next(right);
                            selectedMinecraftVersion.next(left);

                            swapDiffSelectionSideIfPresent();
                        }}
                    />
                </VersionComparisonMenu>
            </Tooltip>
            <VersionSelector selectedVersion={selectedMinecraftVersion} selectedMapping={selectedMapping} minWidth={96} />
        </Flex>
    );
};

export default DiffVersionSelection;
