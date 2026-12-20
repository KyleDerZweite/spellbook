import { expect, test } from '@playwright/test';
import { attachErrorGuard, gotoReady, uniqueCredentials } from './helpers.ts';

test('register, persist session across reload, logout, and sign back in', async ({ page }) => {
	const errors = attachErrorGuard(page);
	const { username, password } = uniqueCredentials();

	await gotoReady(page, '/auth/register');
	await page.locator('[name=username]').fill(username);
	await page.locator('[name=password]').fill(password);
	await page.getByRole('button', { name: 'Create an account', exact: true }).click();
	await page.waitForURL((url) => !url.pathname.startsWith('/auth/'));

	const sessionBefore = await page.context().request.get('/api/v1/auth/session');
	expect(sessionBefore.status()).toBe(200);

	await page.reload();
	await expect(page.locator('[data-global-search-ready="true"]')).toBeAttached();
	const sessionAfterReload = await page.context().request.get('/api/v1/auth/session');
	expect(sessionAfterReload.status()).toBe(200);

	// Sign out via Account ActionMenu
	const accountTrigger = page.locator('nav button[aria-label="Account menu"]');
	await expect(accountTrigger).toBeVisible();
	await accountTrigger.click();
	const menu = page.getByRole('menu');
	await expect(menu).toBeVisible();
	await menu.getByRole('menuitem', { name: 'Sign out', exact: true }).click();
	await page.waitForURL((url) => url.pathname === '/' || url.pathname.startsWith('/auth/'));

	const sessionAfterLogout = await page.context().request.get('/api/v1/auth/session');
	expect(sessionAfterLogout.status()).toBe(401);

	// Sign back in with the same credentials
	await gotoReady(page, '/auth/login');
	await page.locator('[name=username]').fill(username);
	await page.locator('[name=password]').fill(password);
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await page.waitForURL((url) => !url.pathname.startsWith('/auth/'));

	const sessionAfterLogin = await page.context().request.get('/api/v1/auth/session');
	expect(sessionAfterLogin.status()).toBe(200);
	expect(errors).toEqual([]);
});
