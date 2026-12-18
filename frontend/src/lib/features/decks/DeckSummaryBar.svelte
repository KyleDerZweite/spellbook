<script lang="ts">
	import { enhance } from '$app/forms';
	import { useLanguage } from '#lib/i18n/context.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import Button from '#lib/components/ui/button/Button.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const selectedDeck = $derived(controller.selectedDeck);
	const removed = $derived(controller.removed);
</script>

{#if selectedDeck}
	<div class="deck-summary">
		<span class="deck-size">
			<i class="ms ms-deck" aria-hidden="true"></i>{controller.total.toLocaleString(
				language.locale
			)}
			{language.t('ui.cards')}
		</span>
		<form
			method="POST"
			action={controller.action('toggleAssembled')}
			use:enhance={controller.save}
			class="assembled-toggle"
		>
			<input type="hidden" name="deckId" value={selectedDeck.id} />
			<input type="hidden" name="assembled" value={selectedDeck.assembled ? 'false' : 'true'} />
			<Button
				type="submit"
				variant={selectedDeck.assembled ? 'default' : 'secondary'}
				aria-pressed={selectedDeck.assembled}
				title={language.t('deck.assembled.toggle.help')}
				disabled={controller.busy || controller.deletedTarget}
			>
				{selectedDeck.assembled ? language.t('deck.assembled') : language.t('deck.assembled.mark')}
			</Button>
		</form>
		{#if controller.data.demoAnalysisUnavailable}
			<p role="status">{language.t('demo.localAnalysis')}</p>
		{:else}<Button
				variant={controller.missingOnly ? 'secondary' : 'ghost'}
				aria-pressed={controller.missingOnly}
				onclick={() => (controller.missingOnly = !controller.missingOnly)}
			>
				{controller.missing}
				{language.t('ui.missing')}
			</Button>
			{#if controller.missing > 0}
				<Button
					variant="secondary"
					onclick={(event) => {
						controller.missingExportTrigger =
							event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
						controller.missingExportOpen = true;
					}}
				>
					{language.t('missingExport.actionShort')}
				</Button>
			{/if}{/if}
		<a
			href="#format-checks"
			class={[
				controller.savedDecks.warnings.length &&
					!controller.savedDecks.legalityError &&
					'legality-badge legality-warning'
			]}
		>
			{controller.savedDecks.legalityError
				? language.t('ui.Format.checks.unavailable')
				: controller.savedDecks.warnings.length
					? selectedDeck.format
						? language.t('deck.legality.notLegalCount', {
								format: selectedDeck.format,
								count: language.number(controller.savedDecks.warnings.length)
							})
						: language.t('message.p0.format.warnings', {
								p0: String(controller.savedDecks.warnings.length)
							})
					: language.t('ui.No.warnings.from.the.available.checks')}
		</a>
		<span class="save-status" role="status">{controller.saveStatus}</span>
		<Button
			class="mobile-search"
			variant="secondary"
			href={controller.flowHref('search')}
			onclick={(event) => {
				event.preventDefault();
				controller.searchTrigger =
					event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
				controller.setSearchOpen(true);
			}}
		>
			<Plus size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.Add.cards')}
		</Button>
	</div>
	{#if removed && removed.deckId === selectedDeck.id}
		<form
			method="POST"
			action={controller.action('addCard')}
			use:enhance={controller.save}
			class="undo-row"
		>
			<input type="hidden" name="requestId" value={controller.data.requestId} />
			<span>{language.t('ui.Removed')} {removed.name}.</span>
			<input type="hidden" name="deckId" value={selectedDeck.id} />
			<input type="hidden" name="catalogCardId" value={removed.catalogCardId} />
			<input type="hidden" name="quantity" value={removed.quantity} />
			<input type="hidden" name="role" value={removed.role} /><input
				type="hidden"
				name="undo"
				value="1"
			/>
			<Button type="submit" variant="ghost" disabled={controller.busy || controller.deletedTarget}>
				{language.t('ui.Undo')}
			</Button>
		</form>
	{/if}
{/if}

<style>
	.deck-summary {
		position: sticky;
		top: var(--app-header-height);
		z-index: 10;
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem 1rem;
		min-height: 3.5rem;
		padding: 0.5rem 0;
		background: var(--color-background);
		border-bottom: 1px solid var(--color-border);
		margin-bottom: 1.5rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.deck-size {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		font-variant-numeric: tabular-nums;
	}
	.deck-summary > a {
		display: inline-flex;
		align-items: center;
		min-height: 2.75rem;
		color: var(--color-text-secondary);
	}
	.legality-badge {
		padding: 0.25rem 0.625rem;
		border-radius: 999px;
		font-weight: 500;
		text-decoration: none;
	}
	.legality-warning {
		color: var(--color-warning);
		background: color-mix(in srgb, var(--color-warning) 14%, transparent);
		border: 1px solid color-mix(in srgb, var(--color-warning) 35%, transparent);
	}
	.save-status {
		margin-left: auto;
		color: var(--color-text-secondary);
	}
	.undo-row {
		display: flex;
		align-items: center;
		gap: 1rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		padding: 0.75rem 0;
	}
	.assembled-toggle {
		display: inline-flex;
	}
	.deck-summary :global(.mobile-search) {
		display: none;
	}
	@media (max-width: 1000px) {
		.deck-summary :global(.mobile-search) {
			display: inline-flex;
			margin-left: auto;
		}
		.deck-summary {
			gap: 0.5rem;
		}
		.save-status:empty {
			display: none;
		}
	}
	@media (max-width: 420px) {
		.deck-summary {
			position: static;
		}
	}
</style>
