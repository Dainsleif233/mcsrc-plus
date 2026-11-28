import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { setupTest, selectMinecraftVersion, waitForBlockingModalToClose } from './test-utils';

test.describe('Patch export', () => {
    test.beforeEach(async ({ page }) => {
        await setupTest(page);
    });

    test('Exports the classes open in tabs as a patch, with an EULA warning', async ({ page }) => {
        await page.goto('/');
        await waitForBlockingModalToClose(page);
        await page.getByRole('button', { name: '对比' }).click();
        await selectMinecraftVersion(page, '26.1-mock-1', 0);
        await selectMinecraftVersion(page, '26.1-mock-2', 1);

        const fileList = page.locator('.diff-file-list');
        await page.locator('input[placeholder="搜索"]').fill('LevelRenderer');
        await fileList.locator('.diff-file-row').first().click();
        await expect(page.locator('.monaco-diff-editor')).toContainText('net.minecraft.client.renderer');

        await page.getByRole('button', { name: '导出 patch' }).click();
        const dialog = page.getByRole('dialog', { name: '导出 patch' });
        await expect(dialog).toContainText('可能违反 Minecraft EULA');

        const list = dialog.getByRole('group', { name: '要导出的类' });
        const checked = list.getByRole('checkbox', { checked: true });
        await expect(checked).toHaveCount(1);
        await expect(list.locator('.patch-export-row').filter({ has: page.getByRole('checkbox', { checked: true }) })).toContainText('LevelRenderer');

        // Select all, then back to none
        const selectAll = dialog.getByRole('checkbox', { name: '全选' });
        await selectAll.check();
        await expect(list.getByRole('checkbox', { checked: false })).toHaveCount(0);
        await selectAll.uncheck();
        await expect(dialog.getByRole('button', { name: /导出 0 个类/ })).toBeDisabled();

        await list.locator('.patch-export-row').filter({ hasText: 'LevelRenderer' }).first().getByRole('checkbox').check();
        const downloadPromise = page.waitForEvent('download');
        await dialog.getByRole('button', { name: /导出 1 个类/ }).click();
        const download = await downloadPromise;

        expect(download.suggestedFilename()).toMatch(/^26\.1-mock-1@.+\.\.26\.1-mock-2@.+\.patch$/);
        const patch = await readFile(await download.path(), 'utf8');
        expect(patch).toMatch(/^diff --git a\/net\/minecraft\/client\/renderer\/LevelRenderer\.java b\/net\/minecraft\/client\/renderer\/LevelRenderer\.java\n/);
        expect(patch).toContain('\n@@ -');
        await expect(dialog).toBeHidden();
    });
});
