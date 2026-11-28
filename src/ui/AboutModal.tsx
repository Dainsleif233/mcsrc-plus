import { SITE_NAME } from "../SiteConfig";
import { Checkbox, Modal } from "antd";
import { useState } from "react";
import { agreedEula } from "../logic/Settings";
import { useObservable } from "../utils/UseObservable";
import { BehaviorSubject } from "rxjs";

export const aboutModalOpen = new BehaviorSubject<boolean>(false);

const AboutModal = () => {
    const accepted = useObservable(agreedEula.observable);
    const isModalOpen = useObservable(aboutModalOpen);

    // Open modal automatically if EULA not accepted
    useState(() => {
        if (!agreedEula.value) {
            aboutModalOpen.next(true);
        }
    });

    const handleCancel = () => {
        if (!accepted) {
            return;
        }

        aboutModalOpen.next(false);
    };

    return (
        <Modal
            title={`关于 ${SITE_NAME}`}
            closable={accepted}
            open={isModalOpen}
            onCancel={handleCancel}
            footer={null}
        >
            <p>注意！本网站不会再分发任何 Minecraft 代码或编译后的字节码。使用本工具时，Minecraft JAR 会直接从 Mojang 的服务器下载到你的设备。你可以查看浏览器的网络请求！</p>
            <Eula onAccept={() => aboutModalOpen.next(false)} />
        </Modal>
    );
};

const Eula = ({ onAccept }: { onAccept: () => void; }) => {
    const accepted = useObservable(agreedEula.observable);

    if (accepted) {
        return <></>;
    }

    return (
        <Checkbox checked={agreedEula.value} onChange={e => {
            agreedEula.value = e.target.checked;
            if (e.target.checked) {
                onAccept();
            }
        }}>
            在使用本网站前，我同意 Minecraft <a href="https://www.minecraft.net/en-us/eula" target="_blank" rel="noreferrer">EULA</a>。
        </Checkbox>);
};


export default AboutModal;
