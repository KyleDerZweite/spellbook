<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import SavedStateStatus from '#lib/saved-state/SavedStateStatus.svelte';
	import MissingCardsDialog from '#lib/components/decks/MissingCardsDialog.svelte';
	import DeckWorkspaceHeader from './DeckWorkspaceHeader.svelte';
	import DeckCreateDialog from './DeckCreateDialog.svelte';
	import DeckFormError from './DeckFormError.svelte';
	import DeckRecoveryPanel from './DeckRecoveryPanel.svelte';
	import DeckOverviewSection from './DeckOverviewSection.svelte';
	import DeckTaskNav from './DeckTaskNav.svelte';
	import DeckSummaryBar from './DeckSummaryBar.svelte';
	import DeckWorkspaceBody from './DeckWorkspaceBody.svelte';
	import DeckLibraryViews from './DeckLibraryViews.svelte';
	import DeckSearchDialog from './DeckSearchDialog.svelte';
	import DeckInspector from './DeckInspector.svelte';
	import { DeckPageController } from './deck-page-controller.svelte.ts';
	import type { DeckActionFormData } from './deck-page-model.ts';
	import type { PageProps } from '../../../routes/mtg/decks/$types';

	let { data, form }: Pick<PageProps, 'data' | 'form'> = $props();
	const language = useLanguage();
	const controller = new DeckPageController({
		get data() {
			return data;
		},
		get form() {
			return form as DeckActionFormData | null | undefined;
		},
		language
	});
	const selectedDeck = $derived(controller.selectedDeck);
	const detailsDraft = $derived(controller.detailsDraft);
</script>

{#if controller.deletedTarget}<p role="alert">
		{language.t(
			'ui.This.Deck.was.removed.elsewhere.Your.draft.is.retained.it.cannot.be.saved.to.the.removed.Deck'
		)}
	</p>{/if}
<SavedStateStatus resource={controller.deckSubscription} />

<svelte:head>
	<title
		>{selectedDeck
			? language.t('message.p0.Decks', { p0: String(selectedDeck.name) })
			: language.t('ui.Decks')} | Spellbook</title
	>
</svelte:head>

<div class="builder workspace-container">
	<DeckWorkspaceHeader {controller} />
	<DeckCreateDialog {controller} />
	<DeckFormError {controller} />
	{#if !controller.saveError && controller.form?.message && !controller.form?.success}<p
			class="notice"
			role="alert"
		>
			{language.message(controller.form.message)}
		</p>{/if}
	{#if selectedDeck && detailsDraft && !controller.editOpen}
		<DeckRecoveryPanel {controller} />
	{/if}
	{#if selectedDeck}
		<DeckOverviewSection {controller} />
		<DeckTaskNav {controller} />
		<DeckSummaryBar {controller} />
		<DeckWorkspaceBody {controller} />
	{:else}
		<DeckLibraryViews {controller} />
	{/if}
</div>

{#if selectedDeck && !controller.data.demoAnalysisUnavailable}
	<MissingCardsDialog
		bind:open={controller.missingExportOpen}
		deckIds={[selectedDeck.id]}
		returnFocus={controller.missingExportTrigger}
	/>
{/if}

<DeckSearchDialog {controller} />
<DeckInspector {controller} />

<style>
	.notice {
		display: flex;
		align-items: center;
		gap: 1rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		padding: 0.75rem 0;
	}
</style>
