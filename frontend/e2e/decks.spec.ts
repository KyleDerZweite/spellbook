import { expect, test } from '@playwright/test';
import { createIsolatedSession, gotoReady } from './helpers.ts';

test('create a deck and verify it persists across reload', async ({ browser, baseURL }) => {
	const session = await createIsolatedSession(browser, baseURL!);
	try {
		await gotoReady(session.page, '/mtg/decks');
		await session.page.getByRole('link', { name: 'New deck', exact: true }).click();
		const dialog = session.page.getByRole('dialog');
		await expect(dialog).toBeVisible();

		const deckName = `E2E Deck ${session.username}`;
		await dialog.locator('input[name="name"], input[type="text"]').first().fill(deckName);
		await dialog.locator('button[type="submit"]').click();
		await expect(dialog).not.toBeVisible();

		await expect(session.page.getByText(deckName).first()).toBeVisible();
		await session.page.reload();
		await expect(session.page.locator('[data-global-search-ready="true"]')).toBeAttached();
		await expect(session.page.getByText(deckName).first()).toBeVisible();
		expect(session.errors).toEqual([]);
	} finally {
		await session.close();
	}
});
