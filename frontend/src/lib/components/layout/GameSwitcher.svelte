<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { page } from '$app/state';
	import ActionMenu from '#lib/components/ui/menu/ActionMenu.svelte';
	import {
		ACTIVE_GAME_COOKIE,
		ALL_GAMES,
		DEFAULT_GAME,
		isHomePathname,
		paletteGameForPathname
	} from '#lib/state/activeGame.svelte.ts';
	import type { Game } from '#lib/search/types.ts';
	import CircleDot from '@lucide/svelte/icons/circle-dot';
	import Eye from '@lucide/svelte/icons/eye';
	import Hexagon from '@lucide/svelte/icons/hexagon';

	const NAME_KEYS = {
		mtg: 'games.mtg',
		pokemon: 'games.pokemon',
		yugioh: 'games.yugioh',
		digimon: 'games.digimon'
	} as const satisfies Record<Game, string>;

	function cookieGame(): string | undefined {
		if (typeof document === 'undefined') return undefined;
		const entry = document.cookie
			.split(';')
			.map((part) => part.trim())
			.find((part) => part.startsWith(`${ACTIVE_GAME_COOKIE}=`));
		return entry?.slice(ACTIVE_GAME_COOKIE.length + 1);
	}

	let selectedGame = $state<Game>(DEFAULT_GAME);
	const isHome = $derived(isHomePathname(page.url.pathname));

	$effect(() => {
		selectedGame = paletteGameForPathname(page.url.pathname, cookieGame());
	});

	// On home routes the switcher stays on the page and only repaints the
	// palette (persisted via the game cookie for the next load/navigation).
	function selectGame(game: Game): void {
		selectedGame = game;
		document.documentElement.dataset.palette = game;
		const oneYear = 60 * 60 * 24 * 365;
		document.cookie = `${ACTIVE_GAME_COOKIE}=${game}; path=/; max-age=${oneYear}; samesite=lax`;
	}

	const triggerLabel = $derived(
		`${language.t('games.select')}: ${language.t(NAME_KEYS[selectedGame])}`
	);

	const items = $derived(
		ALL_GAMES.map((game) => ({
			label:
				game === 'mtg'
					? language.t(NAME_KEYS[game])
					: `${language.t(NAME_KEYS[game])} · ${language.t('games.comingSoon')}`,
			...(isHome ? { onSelect: () => selectGame(game) } : { href: `/${game}/search` }),
			icon:
				game === 'mtg'
					? mtgIcon
					: game === 'pokemon'
						? pokemonIcon
						: game === 'yugioh'
							? yugiohIcon
							: digimonIcon
		}))
	);
</script>

<ActionMenu label={triggerLabel} {items} iconOnly sheetOnMobile>
	{#snippet trigger()}
		{#if selectedGame === 'mtg'}
			{@render mtgIcon()}
		{:else if selectedGame === 'pokemon'}
			{@render pokemonIcon(20)}
		{:else if selectedGame === 'yugioh'}
			{@render yugiohIcon(20)}
		{:else}
			{@render digimonIcon(20)}
		{/if}
	{/snippet}
</ActionMenu>

{#snippet mtgIcon(size = 16)}
	<span class="game-icon" data-palette="mtg">
		<i class="ms ms-planeswalker game-symbol" style="font-size: {size * 1.2}px;" aria-hidden="true"
		></i>
	</span>
{/snippet}
{#snippet pokemonIcon(size = 16)}
	<span class="game-icon" data-palette="pokemon">
		<CircleDot {size} aria-hidden="true" class="shrink-0" />
	</span>
{/snippet}
{#snippet yugiohIcon(size = 16)}
	<span class="game-icon" data-palette="yugioh">
		<Eye {size} aria-hidden="true" class="shrink-0" />
	</span>
{/snippet}
{#snippet digimonIcon(size = 16)}
	<span class="game-icon" data-palette="digimon">
		<Hexagon {size} aria-hidden="true" class="shrink-0" />
	</span>
{/snippet}

<style>
	/* Each game icon carries its own palette: palettes.css defines
	   --color-primary per data-palette, in both themes. */
	.game-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		color: var(--color-primary);
		line-height: 1;
	}
	.game-symbol {
		line-height: 1;
	}
</style>
