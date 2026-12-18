<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import { MAX_MISSING_EXPORT_DECKS } from '@spellbook/contracts/decks.ts';

	let {
		enhanced,
		selectingForExport,
		analysisUnavailable,
		selectedDeckIds,
		atSelectionLimit,
		onOpenMissing,
		onClear,
		onCancel
	}: {
		enhanced: boolean;
		selectingForExport: boolean;
		analysisUnavailable: boolean;
		selectedDeckIds: string[];
		atSelectionLimit: boolean;
		onOpenMissing: (event: MouseEvent) => void;
		onClear: () => void;
		onCancel: () => void;
	} = $props();

	const language = useLanguage();
</script>

{#if enhanced && selectingForExport && !analysisUnavailable}
	<div class="selection-bar" role="region" aria-label={language.t('missingExport.selectDecks')}>
		<span class="selection-count">
			{language.t(`missingExport.selectedCount.${language.plural(selectedDeckIds.length)}`, {
				count: language.number(selectedDeckIds.length)
			})}
			{#if atSelectionLimit}
				<small class="selection-limit">
					· {language.t('missingExport.selectionLimit', {
						max: language.number(MAX_MISSING_EXPORT_DECKS)
					})}
				</small>
			{/if}
		</span>
		<div class="selection-actions">
			<Button variant="default" disabled={selectedDeckIds.length === 0} onclick={onOpenMissing}>
				{language.t('missingExport.action')}
			</Button>
			{#if selectedDeckIds.length > 0}
				<Button variant="ghost" onclick={onClear}>
					{language.t('missingExport.clearSelection')}
				</Button>
			{/if}
			<Button variant="secondary" onclick={onCancel}>
				{language.t('ui.Cancel')}
			</Button>
		</div>
	</div>
{/if}

<style>
	.selection-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.625rem 0.875rem;
		margin: 0.75rem 0 0.25rem;
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
		background: var(--color-surface);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.selection-count {
		font-weight: 500;
	}
	.selection-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
</style>
