import { test, expect } from '@playwright/test';
import { setupTest, waitForBlockingModalToClose } from './test-utils';

test('Selects a comparison from the launcher swap button before comparing', async ({ page }) => {
    await setupTest(page);
    await page.goto('/');
    await waitForBlockingModalToClose(page);

    await page.getByRole('button', { name: '设置' }).click();
    await page.getByRole('menuitem', { name: '工具' }).click();
    await page.getByRole('button', { name: '打开元数据浏览器' }).click();

    const swapButton = page.getByRole('button', { name: '交换启动器版本' });
    await expect(swapButton).toBeDisabled();
    await swapButton.locator('..').click({ button: 'right' });
    await page.getByRole('menuitem', { name: '对比最近两个快照' }).click();

    const dialog = page.getByRole('dialog', { name: 'Minecraft 启动器元数据' });
    await expect(dialog.getByRole('button', { name: '启动器版本', exact: true })).toContainText('26.1-mock-2');
    await expect(dialog.getByRole('button', { name: '对比启动器版本', exact: true })).toContainText('26.1-mock-3');
    await expect(swapButton).toBeEnabled();
});
