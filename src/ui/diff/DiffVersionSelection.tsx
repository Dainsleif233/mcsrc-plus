import { Flex, Button, Tooltip } from "antd";
import { SwapOutlined } from "@ant-design/icons";
import { getLeftDiff, getRightDiff } from "../../logic/Diff";
import { minecraftVersions } from "../../logic/MinecraftApi";
import VersionSelector from "../VersionSelector";
import { swapDiffSelectionSideIfPresent } from "../../logic/State";
import { useObservable } from "../../utils/UseObservable";
import VersionComparisonMenu from "../VersionComparisonMenu";

const DiffVersionSelection = () => {
    const versions = useObservable(minecraftVersions) ?? [];

    return (
        <Flex align="center" gap={8}>
            <VersionSelector selectedVersion={getLeftDiff().selectedVersion} selectedMapping={getLeftDiff().selectedMapping} minWidth={96} />
            <Tooltip title="交换两侧（右键可选择常用对比）">
                <VersionComparisonMenu
                    versions={versions}
                    onSelect={({ left, right }) => {
                        getLeftDiff().selectedMapping.next(null);
                        getRightDiff().selectedMapping.next(null);
                        getLeftDiff().selectedVersion.next(left);
                        getRightDiff().selectedVersion.next(right);
                    }}
                >
                    <Button
                        aria-label="交换版本"
                        icon={<SwapOutlined />}
                        size="small"
                        onClick={() => {
                            const left = getLeftDiff().selectedVersion.getValue();
                            const right = getRightDiff().selectedVersion.getValue();
                            const leftMapping = getLeftDiff().selectedMapping.getValue();
                            const rightMapping = getRightDiff().selectedMapping.getValue();
                            getLeftDiff().selectedMapping.next(rightMapping);
                            getRightDiff().selectedMapping.next(leftMapping);
                            getLeftDiff().selectedVersion.next(right);
                            getRightDiff().selectedVersion.next(left);

                            swapDiffSelectionSideIfPresent();
                        }}
                    />
                </VersionComparisonMenu>
            </Tooltip>
            <VersionSelector selectedVersion={getRightDiff().selectedVersion} selectedMapping={getRightDiff().selectedMapping} minWidth={96} />
        </Flex>
    );
};

export default DiffVersionSelection;
