import { test, expect } from '@playwright/test';
import { setupTest, selectMinecraftVersion, waitForDecompiledContent } from './test-utils';

test.describe('JAR download prompt', () => {
    test.beforeEach(async ({ page }) => {
        await setupTest(page);
        await page.addInitScript(() => {
            localStorage.setItem('setting_auto_download_jars', 'false');
            localStorage.setItem('setting_downloaded_jars', '[]');
        });
    });

    test('Downloads only after the button is pressed', async ({ page }) => {
        let jarRequests = 0;
        page.on('request', request => {
            if (request.url().endsWith('.jar')) jarRequests++;
        });

        await page.goto('/');
        const download = page.getByRole('button', { name: 'Download Minecraft 26.1-mock-3' });
        await expect(download).toBeVisible();
        expect(jarRequests).toBe(0);

        await download.click();
        await expect(download).toBeHidden();
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        await selectMinecraftVersion(page, '26.1-mock-2');
        await expect(page.getByRole('button', { name: 'Download Minecraft 26.1-mock-2' })).toBeVisible();
    });

    test('Opens a JAR downloaded before without asking', async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('setting_downloaded_jars', JSON.stringify(['26.1-mock-3@none']));
        });
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');
        await expect(page.getByRole('button', { name: /^Download Minecraft/ })).toBeHidden();
    });
});
