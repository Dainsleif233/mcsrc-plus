import ProgressModal from "./ProgressModal";
import JarDownloadPrompt from "./JarDownloadPrompt";
import AboutModal from "./AboutModal";
import SettingsModal from "./settings/SettingsModal";
import StructureModal from "./StructureModal";
import { JarDecompilerModal, JarDecompilerProgressModal } from "./JarDecompilerModal";
import IndexProgressNotification from "./IndexProgressNotification";
import LauncherMetaModal from "./meta/LauncherMetaModal";

const Modals = () => {
    return (
        <>
            <IndexProgressNotification />
            <JarDownloadPrompt />
            <ProgressModal />
            <AboutModal />
            <SettingsModal />
            <LauncherMetaModal />
            <StructureModal />
            <JarDecompilerModal />
            <JarDecompilerProgressModal />
        </>
    );
};

export default Modals;
