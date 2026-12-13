import { expect, test } from '@playwright/test';
import { waitForDecompiledContent, setupTest } from './test-utils';

test.describe('Decompilation', () => {
    test.beforeEach(async ({ page }) => {
        await setupTest(page);
    });

    test('Decompiles default class on initial load', async ({ page }) => {
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');
    });

    test('keeps cached source for both lambda display settings', async ({ page }) => {
        await page.goto('/2/26.1-mock-3/net/minecraft/ChatFormatting');
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        await page.getByRole('button', { name: '设置' }).click();
        await page.getByRole('menuitem', { name: '代码' }).click();
        await page.getByText('带 lambda 名称的源代码', { exact: true }).click();

        await page.getByRole('menuitem', { name: '工具' }).click();
        await page.getByTestId('jar-decompiler').click();
        await page.getByRole('button', { name: /^清\s*除$/ }).click();
        await page.locator('.ant-popconfirm').getByRole('button', { name: /^确\s*定$/ }).click();
        await expect(page.getByText('已从缓存中删除 2 个类。')).toBeVisible();
    });

    test('Decompile many classes', async ({ page }) => {
        await page.goto('/');
        await page.getByText('ChatFormatting', { exact: true }).click();
        await waitForDecompiledContent(page, 'enum ChatFormatting');

        await page.getByRole('button', { name: '设置' }).click();
        await page.getByRole('menuitem', { name: '工具' }).click();
        await page.getByTestId('jar-decompiler').click();

        const splitsInput = page.getByTestId('jar-decompiler-splits').first();
        await splitsInput.waitFor();
        await splitsInput.fill('1');

        await page.getByTestId('jar-decompiler-ok').click();

        const result = page.getByTestId('jar-decompiler-result').first();
        await result.waitFor();
        await expect(result).toContainText(/反编译 [1-9][0-9]* 个新类/);
    });
});
