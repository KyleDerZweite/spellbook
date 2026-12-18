<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import DeckLibrary from '#lib/components/decks/DeckLibrary.svelte';
	import SuperbrewDiscovery from '#lib/components/decks/SuperbrewDiscovery.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
</script>

<nav class="deck-views" aria-label={language.t('deckDiscovery.viewsAria')}>
	<a
		href="/mtg/decks"
		class:active={controller.data.tab !== 'discovery'}
		aria-current={controller.data.tab !== 'discovery' ? 'page' : undefined}
	>
		{language.t('deckDiscovery.tab.library')}
	</a><a
		href="/mtg/decks?tab=discovery"
		class:active={controller.data.tab === 'discovery'}
		aria-current={controller.data.tab === 'discovery' ? 'page' : undefined}
	>
		{language.t('deckDiscovery.tab.discovery')}
	</a>
</nav>
{#if controller.data.tab === 'discovery'}
	<SuperbrewDiscovery
		discovery={controller.data.discovery}
		state={controller.data.discoveryState}
		readError={controller.data.discoveryReadError}
		demo={controller.isDemo}
	/>
{:else}
	<DeckLibrary
		page={controller.data.deckLibrary}
		accountId={controller.data.user?.accountId ?? ''}
		demoSession={controller.adapter.demoSession}
		analysisUnavailable={controller.data.demoAnalysisUnavailable}
	/>
{/if}

<style>
	.deck-views {
		display: flex;
		gap: 1.25rem;
		margin-bottom: 1rem;
		border-bottom: 1px solid var(--color-border);
	}
	.deck-views a {
		display: inline-flex;
		align-items: center;
		min-height: var(--target-min, 2.75rem);
		padding-inline: 0.125rem;
		text-decoration: none;
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
		font-weight: 500;
		color: var(--color-text-secondary);
		border-bottom: 2px solid transparent;
		margin-bottom: -1px;
	}
	.deck-views a.active {
		color: var(--color-text-primary);
		border-bottom-color: currentColor;
	}
</style>
