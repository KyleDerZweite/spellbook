<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import ActionMenu from '#lib/components/ui/menu/ActionMenu.svelte';
	import { activeGameState, AVAILABLE_GAMES, PLANNED_GAMES } from '#lib/state/activeGame.svelte.ts';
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

	const triggerLabel = $derived(
		`${language.t('games.select')}: ${language.t(NAME_KEYS[activeGameState.current])}`
	);

	const items = $derived([
		...AVAILABLE_GAMES.map((game) => ({
			label: language.t(NAME_KEYS[game]),
			href: `/${game}/search`,
			icon: game === 'mtg' ? mtgIcon : undefined
		})),
		...PLANNED_GAMES.map((game) => ({
			label: `${language.t(NAME_KEYS[game])} · ${language.t('games.comingSoon')}`,
			href: `/${game}/search`,
			icon: game === 'pokemon' ? pokemonIcon : game === 'yugioh' ? yugiohIcon : digimonIcon
		}))
	]);
</script>

<ActionMenu label={triggerLabel} {items} iconOnly sheetOnMobile>
	{#snippet header()}
		<a class="hub-link" href="/dashboard">{language.t('games.hub.title')}</a>
	{/snippet}
	{#snippet trigger()}
		<i class="ms ms-planeswalker game-symbol" aria-hidden="true"></i>
	{/snippet}
</ActionMenu>

{#snippet mtgIcon()}<i class="ms ms-planeswalker game-symbol-menu" aria-hidden="true"></i>{/snippet}
{#snippet pokemonIcon()}<CircleDot size={16} aria-hidden="true" class="shrink-0" />{/snippet}
{#snippet yugiohIcon()}<Eye size={16} aria-hidden="true" class="shrink-0" />{/snippet}
{#snippet digimonIcon()}<Hexagon size={16} aria-hidden="true" class="shrink-0" />{/snippet}

<style>
	.game-symbol {
		font-size: 1.2rem;
		color: var(--color-warning);
	}
	.game-symbol-menu {
		font-size: 1rem;
		color: var(--color-warning);
	}
	.hub-link {
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		font-weight: 600;
		text-decoration: none;
	}
	.hub-link:hover {
		color: var(--color-text-primary);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
</style>
