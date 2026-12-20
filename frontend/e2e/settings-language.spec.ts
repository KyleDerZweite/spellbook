import { expect, test } from '@playwright/test';
import { createIsolatedSession, gotoReady } from './helpers.ts';

test('settings page and EN/DE language toggle persist for isolated user', async ({
	browser,
	baseURL
}) => {
	const session = await createIsolatedSession(browser, baseURL!);
	try {
		await gotoReady(session.page, '/settings');
		await expect(session.page.locator('main')).toBeVisible();

		const menu = session.page.locator('details.language-control');
		await menu.locator('> summary').click();
		await menu.locator('button[name=locale][value=de]').click();
		await expect(menu).not.toHaveAttribute('open', '');
		await expect(session.page.locator('html')).toHaveAttribute('lang', 'de');

		await session.page.reload();
		await expect(session.page.locator('html')).toHaveAttribute('lang', 'de');

		await menu.locator('> summary').click();
		await menu.locator('button[name=locale][value=en]').click();
		await expect(menu).not.toHaveAttribute('open', '');
		await expect(session.page.locator('html')).toHaveAttribute('lang', 'en');
		expect(session.errors).toEqual([]);
	} finally {
		await session.close();
	}
});
