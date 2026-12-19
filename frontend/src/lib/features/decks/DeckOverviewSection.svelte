<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import DeckOverview from '#lib/components/decks/DeckOverview.svelte';
	import DeckEditDialog from './DeckEditDialog.svelte';
	import DeckImportDialog from './DeckImportDialog.svelte';
	import DeckDeleteDialog from './DeckDeleteDialog.svelte';
	import DeckPendingExportDialog from './DeckPendingExportDialog.svelte';
	import DeckPhaseRsDialog from './DeckPhaseRsDialog.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const selectedDeck = $derived(controller.selectedDeck);
</script>

{#if selectedDeck}
	<section class="deck-overview" aria-label={language.t('ui.Deck.overview')}>
		{#if controller.data.demoDeckChanged}<p role="status">
				{language.t('demo.localDeckActions')}
			</p>{/if}
		<DeckOverview
			cards={controller.deckCards}
			documents={controller.savedDecks.deckDocuments}
			availability={controller.availability}
			estimates={controller.savedDecks.valueEstimates}
			valuationError={controller.savedDecks.valuationError?.message}
			onInspect={controller.inspect}
		/>
		{#if selectedDeck.description}<details class="deck-notes" open>
				<summary>{language.t('ui.Deck.notes')}</summary>
				<p class="muted">{selectedDeck.description}</p>
			</details>{/if}
		<div class="deck-actions">
			<DeckEditDialog {controller} />
			{#if controller.isDemo && controller.data.flow === 'import'}
				<p role="status">{language.t('demo.importDisabled')}</p>
			{/if}
			<DeckImportDialog {controller} />
			<DeckDeleteDialog {controller} />
			<DeckPendingExportDialog {controller} />
			<DeckPhaseRsDialog {controller} />
		</div>
	</section>
{/if}

<style>
	.deck-overview,
	.deck-actions {
		display: contents;
	}
	.deck-notes {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		margin: 0 0 1rem;
	}
	.deck-notes p {
		max-width: 60rem;
		margin-top: 0.5rem;
	}
	.muted {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
	}
	summary {
		cursor: pointer;
	}
</style>
