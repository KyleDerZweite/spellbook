import { createHash } from 'node:crypto';
import { negotiateLocale, LOCALE_COOKIE } from '#lib/i18n/locale.ts';
import type { Handle } from '@sveltejs/kit/hooks';
import { error } from '@sveltejs/kit';
import { RemoteClient } from '#lib/server/remote/client.ts';
import { remoteConfiguration } from '#lib/server/remote/config.ts';
import { RemoteError } from '#lib/server/remote/errors.ts';
import { requireFormOrigin } from '#lib/server/auth/csrf.ts';
// Side effect: validates REGISTRATION_ENABLED and DEMO_LOGIN_ENABLED at startup.
import '#lib/server/auth/registration.ts';
import '#lib/server/auth/demo.ts';
import { NO_INDEX_ROBOTS_TAG, createNoIndexRedirect } from '#lib/seo/site.ts';
import { SESSION_COOKIE, clearSessionCookie, inspectSession } from '#lib/server/auth/session.ts';
import {
	ACTIVE_GAME_COOKIE,
	DEFAULT_GAME,
	paletteGameForPathname,
	isAvailableGame
} from '#lib/state/activeGame.svelte.ts';

const PUBLIC_PATH_PREFIXES = ['/auth/', '/privacy', '/terms'];
const PROTECTED_PATH_PREFIXES = [
	'/dashboard',
	'/mtg/inventory',
	'/mtg/decks',
	'/mtg/scan',
	'/mtg/cardstation',
	'/settings',
	'/app/connect'
];
const NO_INDEX_PATH_PREFIXES = [
	'/auth/',
	'/api/',
	'/oauth2/',
	'/mtg/',
	'/settings',
	'/app',
	'/pokemon',
	'/yugioh',
	'/digimon',
	'/dashboard',
	'/design-system'
];
const PROXIED_PROTOCOL_PATHS = new Set(['/mcp', '/oauth2/token', '/oauth2/revoke']);
const SINGLE_HEADERS = new Set(['authorization', 'origin', 'content-type']);

function isPublicPath(pathname: string): boolean {
	return pathname === '/' || PUBLIC_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function isProtectedPath(pathname: string): boolean {
	return PROTECTED_PATH_PREFIXES.some(
		(prefix) => pathname === prefix || pathname.startsWith(prefix + '/')
	);
}

export const handle: Handle = async ({ event, resolve }) => {
	// Adapter-node retains raw lines here even when Fetch has joined or discarded duplicates.
	const rawHeaders = event.platform?.req?.rawHeaders ?? [];
	const seen = new Set<string>();
	for (let index = 0; index < rawHeaders.length; index += 2) {
		const name = rawHeaders[index].toLowerCase();
		if (!SINGLE_HEADERS.has(name)) continue;
		if (seen.has(name)) {
			return Response.json(
				{ status: 400, message: 'Invalid request' },
				{
					status: 400,
					headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': NO_INDEX_ROBOTS_TAG }
				}
			);
		}
		seen.add(name);
	}
	const pathname = event.url.pathname;
	// The API authenticates the raw request and owns its Origin and cache policy.
	if (
		pathname.startsWith('/api/') ||
		pathname === '/openapi.json' ||
		PROXIED_PROTOCOL_PATHS.has(pathname) ||
		pathname.startsWith('/.well-known/oauth-')
	) {
		const response = await resolve(event);
		response.headers.set('X-Robots-Tag', NO_INDEX_ROBOTS_TAG);
		return response;
	}
	requireFormOrigin(event);
	event.locals.locale = negotiateLocale(
		event.cookies.get(LOCALE_COOKIE),
		event.request.headers.get('accept-language')
	);
	if (pathname === '/language') return resolve(event);

	if (pathname === '/mtg' || pathname === '/mtg/') {
		return createNoIndexRedirect(`/mtg/search${event.url.search}`, 308);
	}

	const token = event.cookies.get(SESSION_COOKIE);
	event.locals.api = new RemoteClient({
		get apiUrl() {
			return remoteConfiguration(event.url).apiUrl;
		},
		get publicOrigin() {
			return remoteConfiguration(event.url).publicOrigin;
		},
		get clientAddress() {
			return event.getClientAddress();
		},
		token,
		signal: event.request.signal
	});
	let inspected;
	try {
		inspected = await inspectSession(token);
	} catch (cause) {
		if (cause instanceof RemoteError) error(cause.status, cause.message);
		throw cause;
	}
	const session = inspected?.user ?? null;
	event.locals.demoSession =
		inspected?.readOnlyDemo && token
			? createHash('sha256').update('spellbook-demo:').update(token).digest('hex')
			: null;
	if (token && !session) clearSessionCookie(event.cookies);
	event.locals.user = session;
	event.locals.mobileBearerUser = null;

	// Seed the active-game cookie on first visit so the client has a
	// deterministic starting point without a flash of content.
	if (!event.cookies.get(ACTIVE_GAME_COOKIE)) {
		event.cookies.set(ACTIVE_GAME_COOKIE, DEFAULT_GAME, {
			path: '/',
			maxAge: 60 * 60 * 24 * 365,
			sameSite: 'lax'
		});
	} else {
		const existing = event.cookies.get(ACTIVE_GAME_COOKIE);
		if (!isAvailableGame(existing)) {
			event.cookies.set(ACTIVE_GAME_COOKIE, DEFAULT_GAME, {
				path: '/',
				maxAge: 60 * 60 * 24 * 365,
				sameSite: 'lax'
			});
		}
	}

	if (!isPublicPath(pathname) && isProtectedPath(pathname) && !session) {
		const returnTo = `${pathname}${event.url.search}`;
		return createNoIndexRedirect(`/auth/login?returnTo=${encodeURIComponent(returnTo)}`);
	}

	const response = await resolve(event, {
		transformPageChunk: ({ html }) =>
			html
				.replace('%website.locale%', event.locals.locale)
				.replace('%website.preload%', event.locals.demoSession ? 'false' : 'hover')
				.replace(
					'%website.palette%',
					paletteGameForPathname(pathname, event.cookies.get(ACTIVE_GAME_COOKIE))
				)
	});
	response.headers.set('Content-Language', event.locals.locale);
	response.headers.append('Vary', 'Cookie, Accept-Language');
	if (
		pathname.startsWith('/auth/') ||
		pathname.startsWith('/oauth2/') ||
		pathname === '/app' ||
		pathname.startsWith('/app/')
	) {
		response.headers.set('Cache-Control', 'no-store');
		response.headers.set('Referrer-Policy', 'no-referrer');
	}
	if (NO_INDEX_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
		response.headers.set('X-Robots-Tag', NO_INDEX_ROBOTS_TAG);
	}

	return response;
};
