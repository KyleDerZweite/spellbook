<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import DeckStatistics from '#lib/components/decks/DeckStatistics.svelte';
	import DeckDiscoveryPanel from './DeckDiscoveryPanel.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
</script>

<aside class="deck-sidebar" aria-label={language.t('ui.Deck.tools.and.analysis')}>
	{#if controller.data.flow !== 'search'}<section
			class="catalog desktop-search"
			aria-label={language.t('ui.Find.cards')}
		>
			<h2 class="catalog-title">{language.t('ui.Add.cards')}</h2>
			<DeckDiscoveryPanel {controller} />
		</section>{/if}
	<DeckStatistics cards={controller.deckCards} documents={controller.savedDecks.deckDocuments} />
</aside>

<style>
	.deck-sidebar {
		display: grid;
		gap: 24px;
		min-width: 0;
	}
	.catalog {
		min-width: 0;
		padding: 1rem;
		background: var(--color-surface);
		border-radius: 0.75rem;
	}
	.catalog-title {
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-section-title);
		line-height: var(--text-section-title--line-height);
		font-weight: 400;
		margin-bottom: 1rem;
	}
	@media (max-width: 1000px) {
		.desktop-search {
			display: none;
		}
	}
</style>
