import { test, expect } from '@playwright/test';
import { waitForDecompiledContent, setupTest } from './test-utils';

test.describe('Search history', () => {
    test.beforeEach(async ({ page }) => {
        await setupTest(page);
    });

    test('Search box takes part in browser form history without leaving the page', async ({ page }) => {
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');
        const url = page.url();

        const searchBox = page.getByRole('searchbox', { name: "搜索类" });
        await expect(searchBox).toHaveAttribute('name', 'mcsrc-search-classes');
        await expect(searchBox).toHaveAttribute('autocomplete', 'on');

        await searchBox.fill('LevelRenderer');
        await searchBox.press('Enter');

        // The submission lands in the hidden iframe, not the app.
        await expect.poll(() => page.frame({ name: 'mcsrc-search-history' })?.url())
            .toContain('mcsrc-search-classes=LevelRenderer');
        expect(page.url()).toBe(url);
        await expect(searchBox).toHaveValue('LevelRenderer');

        const searchResult = page.getByText('net/minecraft/client/renderer/LevelRenderer', { exact: true });
        await searchResult.click();
        await waitForDecompiledContent(page, 'class LevelRenderer');
    });
});
