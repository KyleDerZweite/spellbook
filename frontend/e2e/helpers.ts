import { randomBytes } from 'node:crypto';
import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

export interface IsolatedSession {
	context: BrowserContext;
	page: Page;
	username: string;
	password: string;
	errors: string[];
	close: () => Promise<void>;
}

export function uniqueCredentials() {
	const suffix = randomBytes(5).toString('hex');
	return {
		username: `e2e_${suffix}`,
		password: `Pass_${suffix}_99!`
	};
}

export function attachErrorGuard(page: Page): string[] {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(String(error)));
	page.on('console', (message) => {
		if (message.type() === 'error' && message.text().includes('svelte.dev/e/')) {
			errors.push(message.text());
		}
	});
	return errors;
}

export async function gotoReady(page: Page, path: string): Promise<void> {
	const response = await page.goto(path);
	expect(response?.status()).toBe(200);
	await expect(page.locator('[data-global-search-ready="true"]')).toBeAttached();
}

export async function createIsolatedSession(
	browser: Browser,
	baseURL: string,
	viewport = { width: 1280, height: 800 }
): Promise<IsolatedSession> {
	const { username, password } = uniqueCredentials();
	const context = await browser.newContext({
		baseURL,
		viewport,
		locale: 'en-US'
	});
	const response = await context.request.post('/api/v1/auth/register', {
		headers: {
			origin: baseURL,
			'content-type': 'application/json'
		},
		data: { username, password }
	});
	expect(response.status(), `Register failed: ${await response.text()}`).toBe(201);
	const body = (await response.json()) as { token?: string };
	expect(body.token, 'Register response must include session token').toBeTruthy();
	await context.addCookies([
		{
			name: 'spellbook_session',
			value: body.token!,
			url: baseURL,
			httpOnly: true,
			sameSite: 'Lax'
		}
	]);
	const sessionCheck = await context.request.get('/api/v1/auth/session');
	expect(sessionCheck.status(), 'Authenticated session cookie must be accepted').toBe(200);
	const page = await context.newPage();
	const errors = attachErrorGuard(page);
	return {
		context,
		page,
		username,
		password,
		errors,
		close: async () => {
			await context.close();
		}
	};
}
