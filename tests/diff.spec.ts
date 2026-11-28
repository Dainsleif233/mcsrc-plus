import { test, expect } from '@playwright/test';
import { setupTest, selectMinecraftVersion, waitForBlockingModalToClose } from './test-utils';

test.describe('Diff View', () => {
    test.beforeEach(async ({ page }) => {
        await setupTest(page);
    });

    test('Opens diff view and selects LevelRenderer', async ({ page }) => {
        await page.goto('/');
        await waitForBlockingModalToClose(page);

        await page.getByRole('button', { name: '对比' }).click();

        await expect(page.getByText('请选择一个文件')).toBeVisible();

        await selectMinecraftVersion(page, '26.1-mock-1', 0);

        await selectMinecraftVersion(page, '26.1-mock-2', 1);

        const fileList = page.locator('.diff-file-list');
        await expect(fileList.locator('.diff-file-row').first()).toBeVisible();

        const searchInput = page.locator('input[placeholder="搜索"]');
        await searchInput.fill('LevelRenderer');

        const firstFileRow = fileList.locator('.diff-file-row').first();
        await expect(firstFileRow).toBeVisible();
        await firstFileRow.click();

        await page.waitForTimeout(500);
        await expect(firstFileRow).toHaveClass(/diff-file-row-selected/);

        const decompilingMessage = page.getByText('反编译中...');
        await expect(decompilingMessage).toBeHidden();

        const editor = page.locator('.monaco-diff-editor');
        await expect(editor).toBeVisible();
        await expect(editor).toContainText('net.minecraft.client.renderer');
    });

    test('Selects the latest two snapshots from the swap button menu', async ({ page }) => {
        await page.goto('/');
        await waitForBlockingModalToClose(page);
        await page.getByRole('button', { name: '对比' }).click();

        await page.getByRole('button', { name: '交换版本' }).click({ button: 'right' });
        await page.getByRole('menuitem', { name: '对比最近两个快照' }).click();

        const selectors = page.locator('.diff-sidebar-panel button:has(.anticon-down)');
        await expect(selectors.nth(0)).toContainText('26.1-mock-2');
        await expect(selectors.nth(1)).toContainText('26.1-mock-3');
    });
});
