<script lang="ts">
	import { onDestroy } from 'svelte';
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Select from '#lib/components/ui/select/Select.svelte';
	import ColorFilter from '#lib/components/cards/ColorFilter.svelte';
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
		selectedColors = $bindable<string[]>([]),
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
		selectedColors: string[];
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

	// Live browser: text inputs apply debounced, every other control applies
	// immediately. The surrounding GET form still works without JavaScript.
	let debounce: ReturnType<typeof setTimeout> | undefined;
	function scheduleFilter() {
		clearTimeout(debounce);
		debounce = setTimeout(() => onNavigateFilters({ page: 1 }), 350);
	}
	onDestroy(() => clearTimeout(debounce));

	function chooseFormat(format: string) {
		selectedFormat = format;
		onNavigateFilters({ format: format as DiscoveryUrlState['format'], page: 1 });
	}
</script>

<form method="GET" action="/mtg/decks" class="discovery-controls" onsubmit={onFilterSubmit}>
	<input type="hidden" name="tab" value="discovery" />
	{#if urlState.source}
		<input type="hidden" name="discSource" value={urlState.source} />
	{/if}
	<input type="hidden" name="discFormat" value={selectedFormat} />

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
			oninput={scheduleFilter}
		/>
	</div>

	<div class="control-field color-field">
		<span class="label" id="disc-color-label">{language.t('ui.Colors')}</span>
		<ColorFilter
			hint
			bind:values={selectedColors}
			onchange={() => onNavigateFilters({ colors: selectedColors, page: 1 })}
		/>
		{#each selectedColors as color (color)}
			<input type="hidden" name="discColor" value={color} />
		{/each}
	</div>

	<div class="control-field format-field">
		<span class="label" id="disc-format-label">{language.t('deckDiscovery.formatLabel')}</span>
		<div class="format-chips" role="group" aria-labelledby="disc-format-label">
			<Button
				type="button"
				size="sm"
				variant={selectedFormat === '' ? 'default' : 'secondary'}
				aria-pressed={selectedFormat === ''}
				onclick={() => chooseFormat('')}
			>
				{language.t('deckDiscovery.formatAll')}
			</Button>
			{#each availableFormats as format (format)}
				<Button
					type="button"
					size="sm"
					variant={selectedFormat === format ? 'default' : 'secondary'}
					aria-pressed={selectedFormat === format}
					onclick={() => chooseFormat(format)}
				>
					{discoveryFormatLabel(format)}
				</Button>
			{/each}
		</div>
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
			oninput={scheduleFilter}
		/>
	</div>

	<div class="control-field">
		<span class="label" id="disc-min-owned-label">
			{language.t('deckDiscovery.minOwnershipLabel')}
		</span>
		<Select
			id="disc-min-owned"
			name="discMinOwned"
			label={language.t('deckDiscovery.minOwnershipLabel')}
			options={minOwnershipOptions}
			value={minOwnershipInput}
			onchange={(value) => {
				minOwnershipInput = value;
				onNavigateFilters({ page: 1 });
			}}
		/>
	</div>

	<div class="control-field">
		<span class="label" id="disc-sort-label">{language.t('deckDiscovery.sortLabel')}</span>
		<Select
			id="disc-sort"
			name="discSort"
			label={language.t('deckDiscovery.sortLabel')}
			options={sortOptions}
			value={selectedSort}
			onchange={(value) => {
				selectedSort = value as DeckDiscoverySort;
				onNavigateFilters({ page: 1 });
			}}
		/>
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

	{#if activeFilters}
		<div class="control-actions">
			<Button href={discoveryHref({})} variant="ghost">
				{language.t('deckDiscovery.clearFilters')}
			</Button>
		</div>
	{/if}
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
	.format-field {
		grid-column: span 2;
	}
	.color-field {
		grid-column: span 2;
	}
	.format-chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-control-gap, 0.5rem);
		align-items: center;
		min-height: var(--target-compact);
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
		.format-field,
		.color-field,
		.mode-field {
			grid-column: auto;
		}
	}
</style>
