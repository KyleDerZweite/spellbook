<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import Button from '#lib/components/ui/button/Button.svelte';
	import type { InventoryQuery } from '@spellbook/contracts/inventory.ts';
	import { inventoryConditions } from '#lib/mtg/inventory-view.ts';
	import { mtgSortLabel } from './format.ts';
	import type { MtgFacets, MtgFilters } from './model.ts';

	let {
		query,
		facets,
		filters
	}: {
		query: InventoryQuery;
		facets: MtgFacets;
		filters: MtgFilters;
	} = $props();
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
	const setOptions = $derived(facets.sets);
	const sortValues = ['name', 'set', 'newest'] as const;
	const variantValues = ['finish', 'condition', 'quantity'] as const;
	const finishOptions = $derived([
		{ value: 'all', label: language.t('ui.All') },
		{ value: 'nonfoil', label: language.t('notice.Nonfoil') },
		{ value: 'foil', label: language.t('notice.Foil') }
	]);
</script>

<form method="GET" class="native-inventory-filters" aria-label={language.t('ui.Inventory.filters')}>
	<input type="hidden" name="pageSize" value="lazy" /><input type="hidden" name="page" value="1" />
	<label>
		{language.t('ui.Search')}<input class="input" type="search" name="q" value={query.q} />
	</label><label>
		{language.t('ui.Sets')}<select class="input" name="set" multiple>
			{#each setOptions as set}<option value={set.code} selected={query.sets.includes(set.code)}>
					{set.name}
				</option>{/each}
		</select>
	</label><label>
		{language.t('ui.Finish')}<select class="input" name="finish">
			{#each finishOptions as option}<option
					value={option.value}
					selected={query.finish === option.value}
				>
					{option.label}
				</option>{/each}
		</select>
	</label><label>
		{language.t('ui.Condition')}<select class="input" name="condition">
			{#each conditionOptions as option}<option
					value={option.value}
					selected={query.condition === option.value}
				>
					{option.label}
				</option>{/each}
		</select>
	</label><label>
		{language.t('ui.Sort')}<select class="input" name="sort">
			{#each sortValues as value}<option {value} selected={query.sort === value}>
					{mtgSortLabel(language, value)}
				</option>{/each}
		</select>
	</label><label>
		{language.t('ui.Direction')}<select class="input" name="dir">
			<option value="asc" selected={query.dir === 'asc'}>
				{language.t('ui.Ascending')}
			</option><option value="desc" selected={query.dir === 'desc'}>
				{language.t('ui.Descending')}
			</option>
		</select>
	</label><label>
		{language.t('ui.Variant')}<select class="input" name="variant">
			<option value="">{language.t('ui.None')}</option>{#each variantValues as value}<option
					{value}
					selected={query.variant === value}
				>
					{mtgSortLabel(language, value)}
				</option>{/each}
		</select>
	</label><label>
		{language.t('ui.Variant.direction')}<select class="input" name="variantDir">
			<option value="asc" selected={query.variantDir === 'asc'}>
				{language.t('ui.Ascending')}
			</option><option value="desc" selected={query.variantDir === 'desc'}>
				{language.t('ui.Descending')}
			</option>
		</select>
	</label><input type="hidden" name="view" value={query.view} />{#if query.group}<input
			type="hidden"
			name="group"
			value={query.group}
		/>{/if}<Button type="submit">{language.t('ui.Apply.filters')}</Button>
</form>

<style>
	.native-inventory-filters {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.native-inventory-filters label {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
</style>
