<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { tick } from 'svelte';
	import FilterPopover from '#lib/components/ui/popover/FilterPopover.svelte';
	import Select from '#lib/components/ui/select/Select.svelte';
	import ColorFilter from '#lib/components/cards/ColorFilter.svelte';
	import { CARD_TYPES, filterOptionLabel, RARITIES } from '#lib/search/filter-options.ts';
	import { cardTypeSymbol } from '#lib/mtg/type-symbol.ts';
	import { mobileSheet } from '#lib/components/ui/dialog/mobile-sheet.ts';
	import { inventoryConditions } from '#lib/mtg/inventory-view.ts';
	import type { MtgFacets, MtgFilters } from './model.ts';
	import { mtgSetName } from './format.ts';

	let {
		filters,
		facets,
		open = $bindable(false),
		field,
		onFieldChange,
		onClosed,
		getReturnTarget,
		setReturnTarget
	}: {
		filters: MtgFilters;
		facets: MtgFacets;
		open?: boolean;
		field: string;
		onFieldChange: (field: 'set' | 'finish' | 'condition') => void;
		onClosed: () => void;
		getReturnTarget: () => HTMLElement | null;
		setReturnTarget: (target: HTMLElement | null) => void;
	} = $props();
	const sets = $derived(facets.sets);
	let setQuery = $state('');
	let setSearchInput = $state<HTMLInputElement | null>(null);
	let finishTrigger = $state<HTMLButtonElement | null>(null);
	let conditionTrigger = $state<HTMLButtonElement | null>(null);

	const conditionOptions = $derived([
		{ value: 'all', label: language.t('ui.All') },
		...inventoryConditions.map((value) => ({
			value,
			label: language.t(
				(
					{
						NM: 'ui.Near.Mint',
						LP: 'ui.Lightly.Played',
						MP: 'ui.Moderately.Played',
						HP: 'ui.Heavily.Played',
						DMG: 'ui.Damaged'
					} as const
				)[value as 'NM']
			)
		}))
	]);
	const finishOptions = $derived([
		{ value: 'all', label: language.t('ui.All') },
		{ value: 'nonfoil', label: language.t('notice.Nonfoil') },
		{ value: 'foil', label: language.t('notice.Foil') }
	]);
	const setName = (code: string) => mtgSetName(sets, code);
	const setOptions = $derived(
		[...new Set([...sets.map((set) => set.code), ...filters.sets])]
			.map((value) => ({ value, label: setName(value) }))
			.sort(
				(a, b) => a.label.localeCompare(b.label, language.locale) || a.value.localeCompare(b.value)
			)
	);
	const visibleSets = $derived(
		setOptions.filter((option) =>
			`${option.label} ${option.value}`.toLowerCase().includes(setQuery.trim().toLowerCase())
		)
	);
	const hasColumnFilters = $derived(
		filters.sets.length > 0 ||
			filters.colors.length > 0 ||
			filters.finish !== 'all' ||
			filters.condition !== 'all'
	);
	function toggleValue(list: string[], value: string): string[] {
		return list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value];
	}
	function toggleSet(code: string) {
		filters.sets = filters.sets.includes(code)
			? filters.sets.filter((value) => value !== code)
			: [...filters.sets, code];
	}
	function focusFilter(event: Event) {
		if (mobileSheet.current && field === 'set') return;
		event.preventDefault();
		void tick().then(() => {
			if (!open) return;
			const target =
				field === 'finish'
					? finishTrigger
					: field === 'condition'
						? conditionTrigger
						: setSearchInput;
			target?.focus();
		});
	}
	function closeFilter(event: Event) {
		if (open) {
			event.preventDefault();
			return;
		}
		const returnTarget = getReturnTarget();
		if (returnTarget?.isConnected) {
			event.preventDefault();
			returnTarget.focus({ preventScroll: true });
		}
		setReturnTarget(null);
		onFieldChange('set');
		setQuery = '';
		onClosed();
	}
</script>

<FilterPopover
	bind:open
	active={hasColumnFilters}
	onOpenAutoFocus={focusFilter}
	onCloseAutoFocus={closeFilter}
>
	<div class="filter-fields">
		<div>
			<span class="label" id="inventory-color-label">{language.t('ui.Colors')}</span>
			<ColorFilter bind:values={filters.colors} hint />
		</div>
		<div>
			<span class="label" id="inventory-rarity-label">{language.t('ui.Rarity')}</span>
			<div class="option-row" role="group" aria-labelledby="inventory-rarity-label">
				{#each RARITIES as rarity (rarity.id)}
					<button
						type="button"
						class="option-chip"
						aria-pressed={filters.rarities.includes(rarity.id)}
						onclick={() => (filters.rarities = toggleValue(filters.rarities, rarity.id))}
					>
						<i class="ms ms-rarity" style:color={rarity.color} aria-hidden="true"></i>
						{filterOptionLabel(rarity, language.locale)}
					</button>
				{/each}
			</div>
		</div>
		<div>
			<span class="label" id="inventory-type-label">{language.t('ui.Card.type')}</span>
			<div class="option-row" role="group" aria-labelledby="inventory-type-label">
				{#each CARD_TYPES as type (type.id)}
					{@const symbol = cardTypeSymbol(type.id)}
					<button
						type="button"
						class="option-chip"
						aria-pressed={filters.types.includes(type.id)}
						onclick={() => (filters.types = toggleValue(filters.types, type.id))}
					>
						{#if symbol}<i class="ms ms-{symbol}" aria-hidden="true"></i>{/if}
						{filterOptionLabel(type, language.locale)}
					</button>
				{/each}
			</div>
		</div>
		<div class="set-filter-heading">
			<label class="label" for="inventory-set-search">{language.t('ui.Sets')}</label><button
				type="button"
				class="filter-reset"
				disabled={filters.sets.length === 0}
				onclick={() => (filters.sets = [])}
			>
				{language.t('ui.Clear')}
			</button>
		</div>
		<input
			bind:this={setSearchInput}
			bind:value={setQuery}
			id="inventory-set-search"
			type="search"
			class="input"
			placeholder={language.t('ui.Find.a.set.by.name.or.code')}
		/>
		<div class="set-options">
			{#each visibleSets as option (option.value)}
				<label class="set-option">
					<input
						type="checkbox"
						checked={filters.sets.includes(option.value)}
						onchange={() => toggleSet(option.value)}
					/><span>{option.label}</span><small>{option.value.toUpperCase()}</small>
				</label>
			{:else}<p class="no-sets">{language.t('ui.No.sets.match.this.search')}</p>{/each}
		</div>
		<div class="variant-filters">
			<div>
				<label class="label" for="inventory-finish-filter">{language.t('ui.Finish')}</label><Select
					id="inventory-finish-filter"
					label={language.t('ui.Filter.by.finish')}
					bind:triggerRef={finishTrigger}
					bind:value={filters.finish}
					options={finishOptions}
				/>
			</div>
			<div>
				<label class="label" for="inventory-condition-filter">
					{language.t('ui.Condition')}
				</label><Select
					id="inventory-condition-filter"
					label={language.t('ui.Filter.by.condition')}
					bind:triggerRef={conditionTrigger}
					bind:value={filters.condition}
					options={conditionOptions}
				/>
			</div>
		</div>
	</div>
</FilterPopover>

<style>
	.filter-fields {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.set-filter-heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.filter-fields .label {
		margin: 0;
	}
	.option-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-top: 0.35rem;
	}
	.option-chip {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 40px;
		padding: 0.3rem 0.6rem;
		border: 1px solid var(--color-border);
		border-radius: 0.375rem;
		background: transparent;
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
		cursor: pointer;
	}
	.option-chip:hover {
		color: var(--color-text-primary);
		border-color: var(--color-border-strong);
	}
	.option-chip[aria-pressed='true'] {
		border-color: var(--color-primary);
		background: color-mix(in srgb, var(--color-primary) 12%, transparent);
		color: var(--color-text-primary);
	}
	.filter-reset {
		min-height: 40px;
		color: var(--color-text-secondary);
		cursor: pointer;
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
		font-weight: 500;
	}
	.filter-reset:disabled {
		opacity: 0.4;
		cursor: default;
	}
	:global(.set-options) {
		min-height: 0;
		margin-bottom: 0.5rem;
	}
	.set-option {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-height: 44px;
		padding: 0.5rem;
		border-radius: 0.375rem;
		cursor: pointer;
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.set-option:hover,
	.set-option:focus-within {
		background: var(--color-muted);
	}
	.set-option input {
		width: 14px;
		height: 14px;
		flex-shrink: 0;
		accent-color: var(--color-primary);
	}
	.set-option > span {
		min-width: 0;
		flex: 1;
		overflow-wrap: anywhere;
	}
	.set-option small {
		color: var(--color-text-muted);
		flex-shrink: 0;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.no-sets {
		padding: 1rem 0.5rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-muted);
	}
	.variant-filters {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}
	.variant-filters > div {
		min-width: 0;
	}
	.variant-filters .label {
		display: block;
		margin-bottom: 0.5rem;
	}
</style>
