import { test, expect } from '@playwright/test';
import { setupTest, waitForDecompiledContent } from './test-utils';

test('opens class history and loads the version list', async ({ page }) => {
    await setupTest(page);
    await page.goto('/2/26.1-mock-3/net/minecraft/ChatFormatting');
    await waitForDecompiledContent(page, 'enum ChatFormatting');
    await page.locator('.class-history-glyph').click();

    const popup = page.getByRole('dialog', { name: '类历史', exact: true });
    await expect(popup).toBeVisible();
    const currentVersion = popup.getByRole('button', { name: '26.1-mock-3，当前版本' });
    await expect(currentVersion).toBeDisabled();
    await expect(currentVersion).toContainText('已变更');
    await expect(popup.getByRole('button', { name: '对比 26.1-mock-3 与 26.1-mock-2' })).toBeVisible();
    await popup.getByRole('button', { name: '关闭类历史' }).click();
    await expect(popup).toBeHidden();
});
