<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import type { Game } from '#lib/search/types.ts';

	type GameSection = 'dashboard' | 'search' | 'inventory' | 'decks';

	const NAME_KEYS = {
		pokemon: 'games.pokemon',
		yugioh: 'games.yugioh',
		digimon: 'games.digimon'
	} as const satisfies Partial<Record<Game, string>>;

	const SECTION_KEYS = {
		dashboard: 'ui.Dashboard',
		search: 'ui.Search',
		inventory: 'ui.Inventory',
		decks: 'ui.Decks'
	} as const satisfies Record<GameSection, string>;

	const SECTIONS: GameSection[] = ['dashboard', 'search', 'inventory', 'decks'];

	let { game, section }: { game: keyof typeof NAME_KEYS; section: GameSection } = $props();

	const name = $derived(language.t(NAME_KEYS[game]));
	const sectionLabel = $derived(language.t(SECTION_KEYS[section]));
</script>

<div class="planned-game">
	<p class="badge">{language.t('games.notAvailableYet')}</p>
	<h1>{sectionLabel}</h1>
	<p class="game-name">{name}</p>
	<p class="body">
		{language.t('games.section.empty', { game: name, section: sectionLabel })}
	</p>
	{#if section === 'search'}
		<div class="stub-search">
			<input
				class="input"
				disabled
				placeholder={language.t('ui.Search.cards')}
				aria-label={language.t('games.section.searchHint')}
			/>
			<p class="hint">{language.t('games.section.searchHint')}</p>
		</div>
	{/if}
	<nav class="section-nav" aria-label={name}>
		{#each SECTIONS as item (item)}
			<a href="/{game}/{item}" aria-current={item === section ? 'page' : undefined}>
				{language.t(SECTION_KEYS[item])}
			</a>
		{/each}
	</nav>
	<div class="actions">
		<a class="btn btn-ghost" href="/{game}">{language.t('games.overview', { game: name })}</a>
		<a class="btn btn-ghost" href="/dashboard">{language.t('games.hub.title')}</a>
	</div>
</div>

<style>
	.planned-game {
		width: 100%;
		max-width: 56rem;
		margin: auto;
		padding: 2.5rem 1rem;
	}
	.badge {
		display: inline-block;
		margin: 0 0 1rem;
		padding: 0.25rem 0.75rem;
		border: 1px solid var(--color-warning);
		border-radius: 999px;
		color: var(--color-warning);
		font-size: var(--text-meta);
		font-weight: 600;
	}
	.planned-game h1 {
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: var(--text-page-title--line-height);
		font-weight: 650;
		letter-spacing: -0.045em;
		margin: 0 0 0.25rem;
	}
	.game-name {
		color: var(--color-text-muted);
		font-size: var(--text-body-compact);
		margin: 0 0 0.75rem;
	}
	.body {
		max-width: 62ch;
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		margin: 0;
	}
	.stub-search {
		max-width: 30rem;
		margin-top: 1.5rem;
	}
	.hint {
		color: var(--color-text-muted);
		font-size: var(--text-meta);
		margin: 0.5rem 0 0;
	}
	.section-nav {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 1.5rem;
	}
	.section-nav a {
		display: inline-flex;
		align-items: center;
		min-height: var(--target-min);
		padding: 0.5rem 0.875rem;
		border: 1px solid var(--color-border);
		border-radius: 999px;
		color: var(--color-text-secondary);
		font-size: var(--text-control);
		font-weight: 500;
		text-decoration: none;
	}
	.section-nav a:hover {
		color: var(--color-text-primary);
	}
	.section-nav a[aria-current='page'] {
		border-color: var(--color-gold);
		color: var(--color-text-primary);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-top: 0.5rem;
	}
</style>
