<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import { localizeLegalityWarning } from '#lib/i18n/presentation.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import DeckDialog from '#lib/components/decks/DeckDialog.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const selectedDeck = $derived(controller.selectedDeck);
	const pendingExport = $derived(controller.pendingExport);
</script>

{#if selectedDeck && pendingExport}
	<DeckDialog
		title={selectedDeck.format
			? language.t('deck.legality.notLegal', { format: selectedDeck.format })
			: language.t('ui.Format.warnings')}
		description={language.t('deck.export.warningDescription', {
			target: pendingExport.label
		})}
		returnFocus={controller.actionsTrigger}
		bind:open={
			() => !!controller.pendingExport,
			(next) => {
				if (!next) controller.pendingExport = null;
			}
		}
	>
		<ul class="export-warnings">
			{#each controller.savedDecks.warnings as warning}<li>
					{localizeLegalityWarning(language.locale, warning)}
				</li>{/each}
		</ul>
		<Button
			href={pendingExport.href}
			download
			variant="default"
			onclick={() => (controller.pendingExport = null)}
		>
			{language.t('deck.export.continue')}
		</Button>
	</DeckDialog>
{/if}

<style>
	.export-warnings {
		padding-left: 1.25rem;
		line-height: var(--text-body-compact--line-height);
		font-size: var(--text-body-compact);
	}
</style>
