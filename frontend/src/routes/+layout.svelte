<script lang="ts">
	import '../app.css';
	import DemoBanner from '#lib/demo/DemoBanner.svelte';
	import { provideLanguage } from '#lib/i18n/context.ts';
	import type { Locale } from '#lib/i18n/locale.ts';
	import { workspaceSavedState } from '#lib/saved-state/workspace.svelte.ts';
	import { afterNavigate } from '$app/navigation';
	import { confirmAuthenticatedNavigation } from '#lib/saved-state/authentication.ts';
	import { untrack, onDestroy } from 'svelte';
	import { savedProfile } from '#lib/saved-state/profile.svelte.ts';
	import Shell from '#lib/components/layout/Shell.svelte';
	import { page } from '$app/state';
	import { parseSearchUrl } from '#lib/search/navigation.ts';
	import { provideSearchSession } from '#lib/search/session.svelte.ts';
	import {
		ACTIVE_GAME_COOKIE,
		activeGameState,
		paletteGameForPathname
	} from '#lib/state/activeGame.svelte.ts';
	import { SITE_NAME } from '#lib/seo/site.ts';
	import type { Snippet } from 'svelte';
	import type { AuthUser } from '#lib/auth/types.ts';
	import type { Game } from '#lib/search/types.ts';
	import type { SocialLink } from '#lib/social.ts';

	interface Props {
		data: {
			locale: Locale;
			user: AuthUser | null;
			activeGame: Game;
			socialLinks: readonly SocialLink[];
			demoSession: string | null;
		};
		children: Snippet;
	}

	let { data, children }: Props = $props();
	let selectedLocale = $state<Locale>();
	const language = provideLanguage(
		() => selectedLocale ?? data.locale,
		(locale) => {
			selectedLocale = locale;
		}
	);
	$effect(() => {
		document.documentElement.lang = language.locale;
	});
	// The route prefix owns the palette; keep <html data-palette> in sync on
	// client-side navigation so the GameSwitcher repaints accents live. The
	// /design-system preview switches only its own subtree and is unaffected.
	$effect(() => {
		const cookieGame = document.cookie
			.split(';')
			.map((part) => part.trim())
			.find((part) => part.startsWith(`${ACTIVE_GAME_COOKIE}=`))
			?.slice(ACTIVE_GAME_COOKIE.length + 1);
		const paletteGame = paletteGameForPathname(page.url.pathname, cookieGame);
		activeGameState.setPaletteGame(paletteGame, false);
	});
	$effect(() => {
		// Demo reads its IndexedDB generation when navigation loads the workspace.
		document.body.dataset.sveltekitPreloadData = data.demoSession ? 'false' : 'hover';
	});
	const search = provideSearchSession();
	if (page.url.pathname === '/mtg/search') search.hydrate(parseSearchUrl(page.url));

	const demoUnavailable = $derived(
		page.url.pathname.startsWith('/mtg/scan') ||
			[
				'/settings/password',
				'/settings/profile-card',
				'/app/connect',
				'/auth/approve',
				'/mtg/decks/import'
			].includes(page.url.pathname)
	);

	let activation = $state('initial');
	let navigation = 0;
	let mounted = true;
	let authentication: AbortController | undefined;
	afterNavigate(({ shallow }) => {
		if (shallow) return;
		const currentNavigation = ++navigation;
		authentication?.abort();
		const accountId = data.user?.accountId;
		if (!accountId || workspaceSavedState.getState() !== 'expired') return;
		const controller = new AbortController();
		authentication = controller;
		const current = () =>
			mounted &&
			currentNavigation === navigation &&
			data.user?.accountId === accountId &&
			workspaceSavedState.getState() === 'expired';
		void confirmAuthenticatedNavigation(accountId, controller.signal, current).then((confirmed) => {
			if (confirmed && current()) activation = crypto.randomUUID();
		});
	});
	$effect(() => {
		const accountId = data.user?.accountId ?? null,
			user = data.user,
			currentActivation = activation;
		untrack(() => {
			workspaceSavedState.start({ accountId, activation: currentActivation });
			savedProfile.start();
			savedProfile.seedUser(user);
		});
	});
	onDestroy(() => {
		mounted = false;
		navigation++;
		authentication?.abort();
		savedProfile.stop();
		workspaceSavedState.stop();
	});

	$effect(() => {
		activeGameState.hydrate(data.activeGame);
	});
</script>

<svelte:head>
	<meta name="application-name" content={SITE_NAME} />
	<meta property="og:site_name" content={SITE_NAME} />
	<meta property="og:type" content="website" />
	<meta name="twitter:card" content="summary" />
	<link rel="describedby" type="text/plain" href="/llms.txt" title="Spellbook agent guide" />
</svelte:head>

<Shell socialLinks={data.socialLinks}>
	{#if workspaceSavedState.getState() === 'expired' && data.user}
		<p role="alert">
			{language.t('session.ended')} <a href="/auth/login">{language.t('session.signIn')}</a>.
		</p>
	{:else}
		{#if data.demoSession}<DemoBanner session={data.demoSession} />{/if}
		{#if data.demoSession && demoUnavailable}
			<p role="status">
				{language.t(
					page.url.pathname === '/mtg/decks/import' ? 'demo.importDisabled' : 'demo.disabled'
				)}
			</p>
		{:else}
			{@render children()}
		{/if}
	{/if}
</Shell>
