<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import { localizeLegalityWarning } from '#lib/i18n/presentation.ts';
	import Layers from '@lucide/svelte/icons/layers';
	import List from '@lucide/svelte/icons/list';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Select from '#lib/components/ui/select/Select.svelte';
	import DeckEntries from '#lib/components/decks/DeckEntries.svelte';
	import DeckTokens from '#lib/components/decks/DeckTokens.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const selectedDeck = $derived(controller.selectedDeck);
	const deckCards = $derived(controller.deckCards);
	const sections = $derived(controller.sections);
	const visibleCards = $derived(controller.visibleCards);
</script>

{#if selectedDeck}
	<section class="deck-list" aria-label={language.t('ui.Deck.cards')} aria-busy={controller.busy}>
		<div class="list-controls">
			<div class="view-controls" aria-label={language.t('ui.Deck.view')}>
				<Button
					variant={controller.displayedView === 'list' ? 'secondary' : 'ghost'}
					aria-pressed={controller.displayedView === 'list'}
					onclick={() => (controller.view = 'list')}
				>
					<List size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.List')}
				</Button>
				<Button
					variant={controller.displayedView === 'stacks' ? 'secondary' : 'ghost'}
					aria-pressed={controller.displayedView === 'stacks'}
					disabled={!controller.mounted}
					onclick={() => (controller.view = 'stacks')}
				>
					<Layers size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.Stacks')}
				</Button>
			</div>
			<input
				class="input"
				type="search"
				aria-label={language.t('ui.Filter.deck.cards')}
				placeholder={language.t('ui.Find.in.this.deck')}
				bind:value={controller.listQuery}
			/><Select
				label={language.t('ui.Sort.deck.cards')}
				bind:value={controller.sortBy}
				options={[
					{ value: 'name', label: language.t('ui.Name') },
					{ value: 'quantity', label: language.t('ui.Quantity') }
				]}
			/>
		</div>
		{#if deckCards.length === 0}<div class="empty-state">
				<Layers size={20} aria-hidden="true" class="mx-auto mb-2 text-text-muted" />
				<p>
					{language.t(
						controller.isDemo
							? 'demo.emptyDeck'
							: 'ui.Search.the.catalog.to.add.a.card.or.import.an.existing.decklist'
					)}
				</p>
			</div>{/if}
		{#each sections as section (section.value)}
			<section aria-label={section.label} class="deck-section">
				<h2>
					{#if section.value === 'commander'}<i class="ms ms-commander" aria-hidden="true"></i>
					{/if}{section.label} <small>{section.count}</small>
				</h2>
				<DeckEntries
					groups={section.groups}
					view={section.value === 'sideboard' || section.value === 'companion'
						? 'list'
						: controller.displayedView}
					showGroupHeadings={section.value === 'main'}
					documents={controller.savedDecks.deckDocuments}
					availability={controller.availability}
					busy={controller.busy}
					updateAction={controller.action('updateCard')}
					requestId={controller.data.requestId}
					submit={controller.save}
					onInspect={controller.inspect}
				/>
			</section>{/each}
		{#key selectedDeck.id}
			<DeckTokens
				tokens={controller.savedDecks.relatedTokens}
				entries={deckCards}
				deckId={selectedDeck.id}
				autoRefresh={selectedDeck.autoRefreshTokens}
				formAction={controller.action('tokenSettings')}
				save={controller.save}
				busy={controller.busy}
			/>
		{/key}

		{#if !visibleCards.length && deckCards.length}<p class="empty-state">
				{language.t('ui.No.deck.cards.match.this.filter')}
			</p>{/if}
		<details
			id="format-checks"
			class="legality"
			open={controller.savedDecks.warnings.length > 0 || !!controller.savedDecks.legalityError}
		>
			<summary>
				{controller.savedDecks.warnings.length && selectedDeck.format
					? language.t('deck.legality.notLegalCount', {
							format: selectedDeck.format,
							count: language.number(controller.savedDecks.warnings.length)
						})
					: `${language.t('ui.Format.checks')}${controller.savedDecks.warnings.length ? ` (${controller.savedDecks.warnings.length})` : ''}`}
			</summary>
			<p class="muted">
				{language.t('deck.legality.nonBlockingNote')}
			</p>
			{#if controller.savedDecks.legalityError}<p class="warning">
					{controller.data.demoDeckChanged
						? language.t('ui.Format.checks.unavailable')
						: controller.savedDecks.legalityError}
				</p>{:else if controller.savedDecks.warnings.length}<ul>
					{#each controller.savedDecks.warnings as warning}<li>
							{localizeLegalityWarning(language.locale, warning)}
						</li>{/each}
				</ul>{:else}<p>{language.t('ui.No.warnings.from.the.available.checks')}</p>{/if}
		</details>
	</section>
{/if}

<style>
	.deck-section {
		margin: 1.5rem 0;
	}
	.deck-section > h2 {
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-section-title);
		line-height: var(--text-section-title--line-height);
		font-weight: 400;
		margin-bottom: 0.75rem;
	}
	.deck-section small {
		color: var(--color-text-secondary);
		font-family: var(--font-body);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.muted {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
	}
	.deck-list {
		min-width: 0;
	}
	.view-controls {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.list-controls {
		display: grid;
		grid-template-columns: auto minmax(8rem, 1fr) minmax(8rem, auto);
		gap: 0.75rem;
		align-items: center;
		margin-bottom: 1rem;
	}
	.list-controls input {
		min-width: 0;
	}
	.legality {
		padding: 1.5rem 0;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		scroll-margin-top: calc(var(--app-header-height) + 6rem);
	}
	summary {
		cursor: pointer;
	}
	.legality ul {
		padding-left: 1.25rem;
		line-height: 1.8;
	}
	.empty-state {
		padding: 3rem 1rem;
		text-align: center;
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	@media (max-width: 1200px) {
		.list-controls {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 1000px) {
		.list-controls {
			grid-template-columns: auto minmax(0, 1fr) 7rem 9rem;
		}
	}
	@media (max-width: 760px) {
		.list-controls {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.list-controls input {
			min-width: 0;
		}
		.view-controls {
			align-items: center;
		}
	}
	@media (max-width: 420px) {
		.list-controls input {
			grid-column: 1 / -1;
			grid-row: 1;
		}
		.view-controls {
			grid-column: 1 / -1;
		}
	}
</style>
