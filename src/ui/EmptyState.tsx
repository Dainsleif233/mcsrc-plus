import { BUILD_REVISION, BUILD_TIME, REPO_URL, SITE_NAME } from "../SiteConfig";
import dayjs from "dayjs";
import React from "react";
import { GithubOutlined, SearchOutlined, LinkOutlined, BranchesOutlined, CopyOutlined, CodeOutlined, AimOutlined } from '@ant-design/icons';
import { Card, Typography, Space, Tooltip, theme } from 'antd';
import { classesList } from "../logic/JarFile";
import { openCodeTab } from "../logic/tabs";
import { useObservable } from "../utils/UseObservable";

const { Title, Paragraph } = Typography;
const { useToken } = theme;

export const EmptyState = () => {
    const { token } = useToken();
    const outerClasses = useObservable(classesList);

    const openRandomClass = () => {
        if (outerClasses && outerClasses.length > 0) {
            const filteredClasses = outerClasses.filter(cls => !cls.endsWith('package-info.class'));
            if (filteredClasses.length > 0) {
                const randomIndex = Math.floor(Math.random() * filteredClasses.length);
                openCodeTab(filteredClasses[randomIndex]);
            }
        }
    };

    const features = [
        {
            icon: <LinkOutlined style={{ fontSize: "18px", color: "#722ed1" }} />,
            title: "版本对比",
            description: "点击版本选择旁的“对比”按钮，并排对比两个版本并查看变更内容"
        },
        {
            icon: <BranchesOutlined style={{ fontSize: "18px", color: "#eb2f96" }} />,
            title: "继承关系可视化",
            description: "在类视图中任意位置右键并选择“查看继承层级”，即可查看该类继承树的可视化图表"
        },
        {
            icon: <SearchOutlined style={{ fontSize: "18px", color: "#52c41a" }} />,
            title: "查找引用",
            description: "在任意声明上右键并选择“查找所有引用”，即可列出引用该类、方法或字段的所有位置"
        },
        {
            icon: <AimOutlined style={{ fontSize: "18px", color: "#1890ff" }} />,
            title: "转到声明",
            description: "在任意类、方法或字段上 Ctrl/Cmd + 单击，或右键选择“转到定义”，即可跳转到其声明位置"
        },
        {
            icon: <CopyOutlined style={{ fontSize: "18px", color: "#faad14" }} />,
            title: "Mixin / Class Tweaker 字符串",
            description: "在任意类、方法或字段上右键并选择“复制 Mixin 目标”或“复制 Class Tweaker / Access Widener”，即可复制可用于 Mixin 或 Class Tweaker 配置的字符串"
        },
        {
            icon: <CodeOutlined style={{ fontSize: "18px", color: "#f5222d" }} />,
            title: "字节码视图",
            description: "在设置的“代码”分类中选择“字节码”，即可查看当前类的 Java 字节码"
        }
    ];

    return (
        <div
            style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                height: "100%",
                color: token.colorText,
                overflowY: "auto",
                fontFamily: token.fontFamily
            }}
        >
            <Space orientation="vertical" size="large" align="center" style={{ padding: "2rem", margin: "auto" }}>
                <img
                    src="/mcsrc_favicon.svg"
                    alt="mcsrc 标志"
                    style={{
                        width: "120px",
                        height: "120px"
                    }}
                />

                <Paragraph style={{
                    fontSize: "18px",
                    marginBottom: 0,
                    color: token.colorTextSecondary,
                    textAlign: "center",
                    fontWeight: "500",
                }}>
                    {SITE_NAME} 是一款基于浏览器的工具，用于查看反编译后的 Minecraft Java 版源代码
                </Paragraph>

                <Paragraph style={{
                    fontSize: "14px",
                    marginBottom: 0,
                    color: token.colorTextTertiary,
                    textAlign: "center"
                }}>
                    从左侧文件树中选择一个文件开始，或{" "}
                    <a
                        onClick={openRandomClass}
                        style={{
                            color: token.colorPrimary,
                            cursor: "pointer",
                            textDecoration: "underline"
                        }}
                    >
                        随机打开一个类
                    </a>
                </Paragraph>

                <div style={{ width: "100%", maxWidth: "700px" }}>
                    <Card
                        style={{
                            background: token.colorBgElevated,
                            border: `1px solid ${token.colorBorderSecondary}`,
                            marginBottom: "24px"
                        }}
                        styles={{ body: { padding: "1.5rem" } }}
                    >
                        <Title level={4} style={{
                            marginTop: 0,
                            marginBottom: "1rem",
                            color: token.colorTextHeading
                        }}>
                            工作原理
                        </Title>
                        <ul style={{
                            margin: 0,
                            paddingLeft: "1.5rem",
                            color: token.colorTextSecondary,
                            lineHeight: "1.8"
                        }}>
                            <li>使用本工具时，Minecraft JAR 会直接从 Mojang 的服务器下载到你的设备。</li>
                            <li>反编译完全在你的浏览器中进行</li>
                            <li>本网站不会再分发任何 Minecraft 代码或字节码</li>
                            <li>由 <a href="https://github.com/Vineflower/vineflower" target="_blank" rel="noreferrer" style={{ color: token.colorPrimary }}>Vineflower</a> 反编译器驱动，通过 <a href="https://www.npmjs.com/package/@run-slicer/vf" target="_blank" rel="noreferrer" style={{ color: token.colorPrimary }}>@run-slicer/vf</a> 项目实现</li>
                        </ul>
                    </Card>

                    <div>
                        <Title level={4} style={{
                            marginTop: 0,
                            marginBottom: "1rem",
                            color: token.colorTextHeading
                        }}>
                            功能
                        </Title>
                        <div style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: "0.75rem",
                            margin: 0
                        }}>
                            {features.map((feature, index) => (
                                <Tooltip key={index} title={feature.description} placement="top">
                                    <div style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "0.5rem",
                                        cursor: "help",
                                        padding: "0.5rem",
                                        borderRadius: "4px",
                                        transition: "background 0.2s",
                                        color: token.colorText
                                    }}
                                        onMouseEnter={(e) => {
                                            e.currentTarget.style.background = token.colorBgTextHover;
                                        }}
                                        onMouseLeave={(e) => {
                                            e.currentTarget.style.background = "transparent";
                                        }}>
                                        {feature.icon}
                                        <span>
                                            {feature.title}
                                        </span>
                                    </div>
                                </Tooltip>
                            ))}
                        </div>
                    </div>
                </div>

                <a
                    href="https://github.com/FabricMC/mcsrc"
                    target="_blank"
                    rel="noreferrer"
                    style={{
                        color: token.colorText,
                        textDecoration: "none",
                        padding: "0.75rem 1.5rem",
                        background: token.colorBgContainer,
                        border: `1px solid ${token.colorBorder}`,
                        borderRadius: "6px",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.5rem",
                        transition: "all 0.2s",
                        marginTop: "24px"
                    }}
                    onMouseEnter={(e) => {
                        e.currentTarget.style.background = token.colorBgTextHover;
                        e.currentTarget.style.borderColor = token.colorBorderSecondary;
                    }}
                    onMouseLeave={(e) => {
                        e.currentTarget.style.background = token.colorBgContainer;
                        e.currentTarget.style.borderColor = token.colorBorder;
                    }}
                >
                    <GithubOutlined style={{ fontSize: "20px" }} />
                    在 GitHub 上 Star
                </a>

                <Typography.Text type="secondary" style={{ fontSize: 12 }} aria-label="构建信息">
                    构建{" "}
                    {BUILD_REVISION
                        ? (
                            <a
                                href={`${REPO_URL}/commit/${BUILD_REVISION}`}
                                target="_blank"
                                rel="noreferrer"
                                title={BUILD_REVISION}
                                style={{ color: token.colorTextSecondary, fontFamily: token.fontFamilyCode }}
                            >
                                {BUILD_REVISION.slice(0, 7)}
                            </a>
                        )
                        : "未知版本"}
                    {" · "}
                    {dayjs(BUILD_TIME).format("YYYY-MM-DD HH:mm")}
                </Typography.Text>
            </Space>
        </div>
    );
};
