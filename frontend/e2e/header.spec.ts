import { expect, test, type Locator, type Page } from '@playwright/test';
import { createIsolatedSession, gotoReady } from './helpers.ts';

async function assertInViewport(locator: Locator, width: number, height: number, name: string) {
	const box = await locator.boundingBox();
	expect(box, `${name} must have a bounding box`).not.toBeNull();
	expect(box!.width, `${name} width`).toBeGreaterThan(0);
	expect(box!.height, `${name} height`).toBeGreaterThan(0);
	expect(box!.x, `${name} left edge`).toBeGreaterThanOrEqual(-1);
	expect(box!.y, `${name} top edge`).toBeGreaterThanOrEqual(-1);
	expect(box!.x + box!.width, `${name} right edge`).toBeLessThanOrEqual(width + 1);
	expect(box!.y + box!.height, `${name} bottom edge`).toBeLessThanOrEqual(height + 1);
}

async function assertMenuOpenAndEscape(
	page: Page,
	trigger: Locator,
	label: string,
	itemName: string,
	width: number,
	height: number
) {
	await expect(trigger).toBeVisible();
	await trigger.click();
	const menu = page.getByRole('menu');
	await expect(menu).toBeVisible();
	await assertInViewport(menu, width, height, label);
	await expect(menu.getByRole('menuitem', { name: itemName, exact: true })).toBeVisible();
	for (const item of await menu.getByRole('menuitem').all()) {
		await assertInViewport(item, width, height, `${label} menu item`);
	}
	await page.keyboard.press('Escape');
	await expect(menu).not.toBeVisible();
	await expect(trigger).toBeFocused();
	await page.waitForFunction(
		() =>
			getComputedStyle(document.body).overflow !== 'hidden' &&
			getComputedStyle(document.documentElement).overflow !== 'hidden' &&
			document.body.style.pointerEvents !== 'none'
	);
}

test('header GameSwitcher and Account ActionMenu stay in viewport and close cleanly (#508)', async ({
	browser,
	baseURL
}) => {
	const session = await createIsolatedSession(browser, baseURL!);
	try {
		for (const { width, height, mobile } of [
			{ width: 390, height: 844, mobile: true },
			{ width: 1280, height: 800, mobile: false }
		]) {
			await session.page.setViewportSize({ width, height });
			await gotoReady(session.page, '/mtg/inventory');
			await assertMenuOpenAndEscape(
				session.page,
				session.page.locator('nav button[aria-label^="Select game:"]').first(),
				`GameSwitcher menu (${width}x${height})`,
				'Magic: The Gathering',
				width,
				height
			);
			if (!mobile) {
				await assertMenuOpenAndEscape(
					session.page,
					session.page.locator('nav button[aria-label="Account menu"]'),
					`Account ActionMenu (${width}x${height})`,
					'Settings',
					width,
					height
				);
			}
		}
		expect(session.errors).toEqual([]);
	} finally {
		await session.close();
	}
});
