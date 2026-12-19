import { translate } from '#lib/i18n/messages.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import { requireSameOrigin } from '#lib/server/auth/local.ts';
import { application } from '#lib/server/composition.ts';
import { RemoteError } from '#lib/server/remote/errors.ts';
import type { OAuthAuthorizationDecision } from '#lib/oauth/types.ts';
import type { Actions, PageServerLoad } from './$types';

const FIELDS = [
	'client_id',
	'redirect_uri',
	'response_type',
	'scope',
	'state',
	'code_challenge',
	'code_challenge_method',
	'resource'
] as const;

function loginRedirect(event: { url: URL }) {
	return redirect(
		303,
		`/auth/login?returnTo=${encodeURIComponent(event.url.pathname + event.url.search)}`
	);
}

export const load: PageServerLoad = async (event) => {
	if (!event.locals.user) loginRedirect(event);
	let preview;
	try {
		preview = await application.oauth.authorizePreview(event.url.search);
	} catch (cause) {
		if (cause instanceof RemoteError)
			error(
				cause.status === 401 ? 401 : 400,
				translate(event.locals.locale, 'oauth.consent.invalid')
			);
		throw cause;
	}
	if (preview.kind === 'Redirect') redirect(303, preview.redirectTo);
	const fields = Object.fromEntries(
		FIELDS.map((key) => {
			const value = event.url.searchParams.has(key) ? event.url.searchParams.get(key) : null;
			return [key, value];
		})
	) as Record<(typeof FIELDS)[number], string | null>;
	return {
		preview,
		fields,
		username: event.locals.user!.username,
		demoSession: !!event.locals.demoSession
	};
};

export const actions: Actions = {
	default: async (event) => {
		if (!event.locals.user) loginRedirect(event);
		requireSameOrigin(event);
		if (event.locals.demoSession)
			return fail(403, {
				message: translate(event.locals.locale, 'oauth.consent.demo')
			});
		const form = await event.request.formData();
		const decision = form.get('decision');
		const review = form.get('review');
		if (
			form.getAll('decision').length !== 1 ||
			(decision !== 'approve' && decision !== 'deny') ||
			typeof review !== 'string' ||
			!review
		)
			return fail(400, {
				message: translate(event.locals.locale, 'oauth.consent.invalid')
			});
		const input: OAuthAuthorizationDecision = { decision, review };
		for (const key of FIELDS) {
			if (!form.has(key)) continue;
			const values = form.getAll(key);
			if (values.length !== 1 || typeof values[0] !== 'string')
				return fail(400, {
					message: translate(event.locals.locale, 'oauth.consent.invalid')
				});
			input[key] = values[0];
		}
		try {
			const result = await application.oauth.authorizeDecision(input);
			redirect(303, result.redirectTo);
		} catch (cause) {
			if (cause instanceof RemoteError)
				return fail(cause.status >= 500 ? 503 : 400, {
					message: translate(event.locals.locale, 'oauth.consent.error')
				});
			throw cause;
		}
	}
};
