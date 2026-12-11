import { normalizeOrigin } from './settings';

const codePattern = /^[A-Za-z0-9_-]{43}$/;

/** Accept only this server's QR approval links, or its opaque public request code. Mirrors frontend/src/lib/auth/qr-code.ts. */
export function parseQrAuthorizationInput(value: string, origin: string): string | null {
	const input = value.trim();
	if (codePattern.test(input)) return input;
	try {
		const url = new URL(input, origin);
		if (
			url.origin !== origin ||
			url.username ||
			url.password ||
			url.pathname !== '/auth/approve' ||
			url.hash ||
			[...url.searchParams.keys()].length !== 1
		)
			return null;
		const code = url.searchParams.get('code');
		return code && codePattern.test(code) ? code : null;
	} catch {
		return null;
	}
}

/** The comparison code shown on both screens: the first 8 characters as `XXXX-XXXX`, case preserved. */
export function formatQrDisplayCode(code: string): string {
	return `${code.slice(0, 4)}-${code.slice(4, 8)}`;
}

/** Parse a mobile link created by a signed-in browser: `<origin>/#mobile-link=<code>`. */
export function parseMobileLink(value: string): { origin: string; code: string } | null {
	try {
		const url = new URL(value.trim());
		const code = /^#mobile-link=(.+)$/.exec(url.hash)?.[1];
		if (!code || !codePattern.test(code) || url.pathname !== '/' || url.search) return null;
		url.hash = '';
		const origin = normalizeOrigin(url.href);
		return origin ? { origin, code } : null;
	} catch {
		return null;
	}
}
