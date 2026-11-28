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
        const download = page.getByRole('button', { name: '下载 Minecraft 26.1-mock-3' });
        await expect(download).toBeVisible();
        expect(jarRequests).toBe(0);

        await download.click();
        await expect(download).toBeHidden();
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        await selectMinecraftVersion(page, '26.1-mock-2');
        await expect(page.getByRole('button', { name: '下载 Minecraft 26.1-mock-2' })).toBeVisible();
    });

    test('Opens a JAR downloaded before without asking', async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('setting_downloaded_jars', JSON.stringify(['26.1-mock-3@none']));
        });
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');
        await expect(page.getByRole('button', { name: /^下载 Minecraft/ })).toBeHidden();
    });

    test('Offers a retry after a failed download and still prompts for other JARs', async ({ page }) => {
        await page.addInitScript(() => {
            localStorage.setItem('setting_auto_download_jars', 'true');
        });
        let failJar = true;
        await page.route('http://localhost:4173/test-data/dummy3.jar', async (route) => {
            if (failJar) {
                await route.abort('failed');
            } else {
                await route.fallback();
            }
        });

        await page.goto('/');
        const retry = page.getByRole('button', { name: '重试 Minecraft 26.1-mock-3' });
        await expect(retry).toBeVisible();
        await expect(page.getByRole('alert')).toContainText('dummy3.jar');

        failJar = false;
        await retry.click();
        await expect(retry).toBeHidden();
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');
    });

    test('Choosing another version after a failure still works', async ({ page }) => {
        await page.route('http://localhost:4173/test-data/dummy3.jar', route => route.abort('failed'));

        await page.goto('/');
        await page.getByRole('button', { name: '下载 Minecraft 26.1-mock-3' }).click();
        await expect(page.getByRole('button', { name: '重试 Minecraft 26.1-mock-3' })).toBeVisible();

        await selectMinecraftVersion(page, '26.1-mock-2');
        await expect(page.getByRole('button', { name: '重试 Minecraft 26.1-mock-3' })).toBeHidden();
        await expect(page.getByRole('button', { name: '下载 Minecraft 26.1-mock-2' })).toBeVisible();
    });
});
