import { test, expect } from '@playwright/test';
import { waitForDecompiledContent, setupTest, selectMinecraftVersion } from './test-utils';

test.describe('Version Switching', () => {
    test.beforeEach(async ({ page }) => {
        await setupTest(page);
    });

    test('can switch versions after a failed download', async ({ page }) => {
        await page.route('**/dummy2.jar', route => route.fulfill({ status: 503 }));
        await page.goto('/2/26.1-mock-1/net/minecraft/ChatFormatting');
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        await selectMinecraftVersion(page, '26.1-mock-2');
        await expect(page.getByRole('button', { name: '重试 Minecraft 26.1-mock-2' })).toBeVisible();
        await selectMinecraftVersion(page, '26.1-mock-3');
        await expect(page.getByText('NavigationChild', { exact: true })).toBeVisible();
    });

    test('Switches between Minecraft versions', async ({ page }) => {
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        await selectMinecraftVersion(page, '26.1-mock-2');

        await page.waitForTimeout(2000);

        await waitForDecompiledContent(page, 'enum ChatFormatting');

        const editor = page.getByRole('code').first();
        await expect(editor).toBeVisible();
    });

    test('Preserves file when switching versions', async ({ page }) => {
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        const searchBox = page.getByRole('searchbox', { name: "搜索类" });
        await searchBox.fill('LevelRenderer');

        const searchResult = page.getByText('net/minecraft/client/renderer/LevelRenderer', { exact: true });
        await searchResult.click();

        await waitForDecompiledContent(page, 'class LevelRenderer');

        await selectMinecraftVersion(page, '26.1-mock-2');

        await page.waitForTimeout(2000);

        await waitForDecompiledContent(page, 'class LevelRenderer');
    });

    test('Opening the version list scrolls to the selected version', async ({ page }) => {
        // A short window so the list has to scroll to show the last version
        await page.setViewportSize({ width: 1280, height: 300 });
        await page.goto('/');
        await selectMinecraftVersion(page, '19w36a');

        await page.locator('button:has(.anticon-down)').first().click();
        const listbox = page.getByRole('listbox', { name: 'Minecraft 版本' });
        await expect(listbox).toBeVisible();
        await expect.poll(() => listbox.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
        await expect(listbox.getByRole('option', { selected: true })).toBeInViewport();
    });
});
