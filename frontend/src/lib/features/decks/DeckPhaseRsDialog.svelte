<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import DeckDialog from '#lib/components/decks/DeckDialog.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const selectedDeck = $derived(controller.selectedDeck);
</script>

{#if selectedDeck}
	<DeckDialog
		title={language.t('deck.phaseRs.action')}
		description={language.t('deck.phaseRs.description')}
		returnFocus={controller.actionsTrigger}
		bind:open={controller.phaseRsOpen}
	>
		<div class="form-stack">
			<p class="muted">
				{language.t('deck.phaseRs.target', { url: controller.phaseRsUrl })}
				· <a href="/settings">{language.t('deck.phaseRs.configureLink')}</a>
			</p>
			<div class="phase-rs-actions">
				{#if controller.phaseRsStatusKey === 'deck.phaseRs.loadFailed'}
					<Button
						type="button"
						variant="default"
						disabled={controller.phaseRsBusy}
						onclick={() => controller.loadPhaseRsDck(selectedDeck.id)}
					>
						{language.t('deck.phaseRs.retry')}
					</Button>
				{:else}
					<Button
						type="button"
						variant="default"
						disabled={controller.phaseRsBusy || !controller.phaseRsDckText}
						onclick={controller.copyDckAndOpenPhaseRs}
					>
						{controller.phaseRsBusy
							? language.t('deck.phaseRs.copying')
							: language.t('deck.phaseRs.copyAndOpen')}
					</Button>
				{/if}
				<Button
					href={`/mtg/decks/${selectedDeck.id}/export?format=dck`}
					variant="secondary"
					download
				>
					{language.t('ui.Export.dck')}
				</Button>
				<Button
					href={`/mtg/decks/${selectedDeck.id}/export?format=dec`}
					variant="secondary"
					download
				>
					{language.t('ui.Export.dec')}
				</Button>
				<Button
					href={controller.phaseRsUrl}
					target="_blank"
					rel="noopener noreferrer"
					variant="ghost"
				>
					{language.t('deck.phaseRs.openOnly')}
				</Button>
			</div>
			{#if controller.phaseRsStatusKey}
				<p role="status" class="muted">{language.t(controller.phaseRsStatusKey)}</p>
			{/if}
		</div>
	</DeckDialog>
{/if}

<style>
	.form-stack {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.muted {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
	}
	.phase-rs-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: center;
	}
</style>
