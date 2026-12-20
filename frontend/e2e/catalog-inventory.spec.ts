import { expect, test } from '@playwright/test';
import { createIsolatedSession, gotoReady } from './helpers.ts';

test('catalog search and inventory workspace render cleanly for isolated user', async ({
	browser,
	baseURL
}) => {
	const session = await createIsolatedSession(browser, baseURL!);
	try {
		await gotoReady(session.page, '/mtg/search?q=Lightning+Bolt');
		await expect(session.page.locator('main')).toBeVisible();

		await gotoReady(session.page, '/mtg/inventory');
		await expect(session.page.locator('main')).toBeVisible();
		expect(session.errors).toEqual([]);
	} finally {
		await session.close();
	}
});
