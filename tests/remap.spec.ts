import { expect, test } from '@playwright/test';
import { setupTest, selectMinecraftVersion, waitForDecompiledContent } from './test-utils';

test.describe('Mapped Minecraft versions', () => {
    test.beforeEach(async ({ page }) => {
        await setupTest(page);
    });

    test('Remaps obfuscated classes before search and decompile', async ({ page }) => {
        await page.goto('/');
        await selectMinecraftVersion(page, '19w36a');

        const searchBox = page.getByRole('searchbox', { name: "搜索类" });
        await searchBox.fill('ChatFormatting');

        await page.getByText('net/minecraft/ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        const editor = page.getByRole('code').first();
        await expect(editor).toContainText('package net.minecraft');
    });

    test('Uses the cached remapped jar when switching back', async ({ page }) => {
        let remapCount = 0;
        page.on('console', message => {
            if (message.text().includes('Remapped') && message.text().includes('19w36a')) {
                remapCount++;
            }
        });

        await page.goto('/');
        await selectMinecraftVersion(page, '19w36a');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');
        await expect.poll(() => remapCount).toBe(1);

        await selectMinecraftVersion(page, '26.1-mock-2');
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        await selectMinecraftVersion(page, '19w36a');
        await waitForDecompiledContent(page, 'enum ChatFormatting');
        await expect.poll(() => remapCount).toBe(1);
    });

    test('Switches the mapping set of a version', async ({ page }) => {
        await page.goto('/');
        await selectMinecraftVersion(page, '19w36a');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        const mappingSelect = page.getByRole('combobox', { name: '映射集' }).first();
        await expect(page.locator('.ant-select').first()).toContainText('Mojang');
        await mappingSelect.click();
        await page.getByRole('option', { name: '无映射（混淆）' }).click();

        await expect(page).toHaveURL(/\/19w36a@none\//);
        await expect(page.locator('.ant-select').first()).toContainText('无映射（混淆）');
        expect(await page.evaluate(() => localStorage.getItem('setting_preferred_mapping'))).toBe('none');
    });

    test('Remaps with reused inflated classes and a compressed cache', async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('setting_reuse_decompressed_classes', 'true');
            localStorage.setItem('setting_compress_remapped_jars', 'true');
        });
        const remapLogs: string[] = [];
        page.on('console', message => {
            if (message.text().startsWith('[remap:19w36a]')) remapLogs.push(message.text());
        });

        await page.goto('/');
        await selectMinecraftVersion(page, '19w36a');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');
        await expect(page.getByRole('code').first()).toContainText('package net.minecraft');

        await expect.poll(() => remapLogs.length).toBe(1);
        expect(remapLogs[0]).toMatch(/ stored=0 deflated=[1-9]/);
    });
});
