<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import { discoveryHref, type DiscoveryUrlState } from '#lib/decks/discovery-query.ts';
	import type {
		DeckDiscoveryInventoryMode,
		DeckDiscoverySort
	} from '@spellbook/contracts/reference-decks.ts';
	import { discoveryFormatLabel } from './superbrew-discovery-model.ts';

	let {
		urlState,
		availableFormats,
		activeFilters,
		searchQuery = $bindable(''),
		selectedFormat = $bindable(''),
		budgetInput = $bindable(''),
		minOwnershipInput = $bindable(''),
		selectedSort = $bindable<DeckDiscoverySort>('missing_cost:asc'),
		inventoryMode = $bindable<DeckDiscoveryInventoryMode>('all'),
		onFilterSubmit,
		onNavigateFilters
	}: {
		urlState: DiscoveryUrlState;
		availableFormats: readonly string[];
		activeFilters: boolean;
		searchQuery: string;
		selectedFormat: string;
		budgetInput: string;
		minOwnershipInput: string;
		selectedSort: DeckDiscoverySort;
		inventoryMode: DeckDiscoveryInventoryMode;
		onFilterSubmit: (event: SubmitEvent) => void;
		onNavigateFilters: (overrides?: Partial<DiscoveryUrlState>) => void;
	} = $props();

	const language = useLanguage();
	const minOwnershipOptions = $derived([
		{ value: '', label: language.t('deckDiscovery.minOwnershipAny') },
		{
			value: '25',
			label: language.t('deckDiscovery.minOwnershipAtLeast', { percent: language.number(25) })
		},
		{
			value: '50',
			label: language.t('deckDiscovery.minOwnershipAtLeast', { percent: language.number(50) })
		},
		{
			value: '75',
			label: language.t('deckDiscovery.minOwnershipAtLeast', { percent: language.number(75) })
		},
		{
			value: '90',
			label: language.t('deckDiscovery.minOwnershipAtLeast', { percent: language.number(90) })
		},
		{
			value: '100',
			label: language.t('deckDiscovery.minOwnershipAtLeast', { percent: language.number(100) })
		}
	]);
	const sortOptions = $derived<{ value: DeckDiscoverySort; label: string }[]>([
		{ value: 'missing_cost:asc', label: language.t('deckDiscovery.sort.missingCost') },
		{ value: 'ownership:desc', label: language.t('deckDiscovery.sort.ownership') },
		{ value: 'meta_share:desc', label: language.t('deckDiscovery.sort.metaShare') },
		{ value: 'name:asc', label: language.t('deckDiscovery.sort.name') }
	]);
</script>

<form method="GET" action="/mtg/decks" class="discovery-controls" onsubmit={onFilterSubmit}>
	<input type="hidden" name="tab" value="discovery" />
	{#if urlState.source}
		<input type="hidden" name="discSource" value={urlState.source} />
	{/if}

	<div class="control-field search-field">
		<label class="label" for="disc-q">{language.t('deckDiscovery.searchLabel')}</label>
		<input
			id="disc-q"
			name="discQ"
			type="search"
			class="input"
			maxlength="200"
			placeholder={language.t('deckDiscovery.searchPlaceholder')}
			bind:value={searchQuery}
		/>
	</div>

	<div class="control-field">
		<label class="label" for="disc-format">{language.t('deckDiscovery.formatLabel')}</label>
		<select
			id="disc-format"
			name="discFormat"
			class="input"
			bind:value={selectedFormat}
			onchange={() => onNavigateFilters({ page: 1 })}
		>
			<option value="">{language.t('deckDiscovery.formatAll')}</option>
			{#each availableFormats as format}
				<option value={format}>{discoveryFormatLabel(format)}</option>
			{/each}
		</select>
	</div>

	<div class="control-field">
		<label class="label" for="disc-budget">{language.t('deckDiscovery.budgetLabel')}</label>
		<input
			id="disc-budget"
			name="discBudget"
			type="number"
			class="input"
			min="0"
			max="1000000"
			step="0.01"
			inputmode="decimal"
			placeholder={language.t('deckDiscovery.budgetPlaceholder')}
			bind:value={budgetInput}
		/>
	</div>

	<div class="control-field">
		<label class="label" for="disc-min-owned">
			{language.t('deckDiscovery.minOwnershipLabel')}
		</label>
		<select
			id="disc-min-owned"
			name="discMinOwned"
			class="input"
			bind:value={minOwnershipInput}
			onchange={() => onNavigateFilters({ page: 1 })}
		>
			{#each minOwnershipOptions as option}
				<option value={option.value}>{option.label}</option>
			{/each}
		</select>
	</div>

	<div class="control-field">
		<label class="label" for="disc-sort">{language.t('deckDiscovery.sortLabel')}</label>
		<select
			id="disc-sort"
			name="discSort"
			class="input"
			bind:value={selectedSort}
			onchange={() => onNavigateFilters({ page: 1 })}
		>
			{#each sortOptions as option}
				<option value={option.value}>{option.label}</option>
			{/each}
		</select>
	</div>

	<div class="control-field mode-field">
		<span class="label" id="disc-mode-label">
			{language.t('deckDiscovery.inventoryModeLabel')}
		</span>
		<div class="mode-toggle" role="group" aria-labelledby="disc-mode-label">
			<input type="hidden" name="discMode" value={inventoryMode} />
			<Button
				type="button"
				variant={inventoryMode === 'all' ? 'default' : 'secondary'}
				aria-pressed={inventoryMode === 'all'}
				onclick={() => {
					inventoryMode = 'all';
					onNavigateFilters({ inventoryMode: 'all', page: 1 });
				}}
			>
				{language.t('deckDiscovery.inventoryMode.all')}
			</Button>
			<Button
				type="button"
				variant={inventoryMode === 'free' ? 'default' : 'secondary'}
				aria-pressed={inventoryMode === 'free'}
				onclick={() => {
					inventoryMode = 'free';
					onNavigateFilters({ inventoryMode: 'free', page: 1 });
				}}
			>
				{language.t('deckDiscovery.inventoryMode.free')}
			</Button>
		</div>
	</div>

	<div class="control-actions">
		<Button type="submit" variant="secondary">
			{language.t('deckDiscovery.applyFilters')}
		</Button>
		{#if activeFilters}
			<Button href={discoveryHref({})} variant="ghost">
				{language.t('deckDiscovery.clearFilters')}
			</Button>
		{/if}
	</div>
</form>

<style>
	.discovery-controls {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
		gap: var(--space-toolbar-group, 0.75rem);
		align-items: end;
		padding: var(--space-page-margin, 1rem);
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
	}
	.control-field {
		display: flex;
		flex-direction: column;
		gap: var(--space-control-inline, 0.25rem);
		min-width: 0;
	}
	.search-field {
		grid-column: span 2;
	}
	.mode-field {
		grid-column: span 2;
	}
	.mode-toggle {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-control-gap, 0.5rem);
		align-items: center;
	}
	.control-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-control-gap, 0.5rem);
		align-items: center;
	}
	@media (max-width: 760px) {
		.search-field,
		.mode-field {
			grid-column: auto;
		}
	}
</style>
