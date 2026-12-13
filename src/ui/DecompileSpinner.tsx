import { LoadingOutlined } from '@ant-design/icons';
import { Spin } from 'antd';
import type { ReactNode } from 'react';

export function DecompileSpinner({ spinning, children }: { spinning: boolean; children: ReactNode }) {
    return (
        <Spin
            indicator={<LoadingOutlined spin />}
            size="large"
            spinning={spinning}
            delay={150}
            description="反编译中..."
            styles={{
                root: { height: '100%', color: 'white' },
                container: { height: '100%' }
            }}
        >
            {children}
        </Spin>
    );
}
