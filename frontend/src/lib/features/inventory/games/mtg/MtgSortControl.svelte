<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import ActionMenu from '#lib/components/ui/menu/ActionMenu.svelte';
	import {
		nextInventoryOrder,
		type InventoryColumn,
		type InventoryOrder
	} from '#lib/mtg/inventory-view.ts';
	import type { MtgFilters } from './model.ts';

	let { filters }: { filters: MtgFilters } = $props();
	function columnDirection(column: InventoryColumn) {
		return filters.order.base === column
			? filters.order.direction
			: filters.order.variant?.column === column
				? filters.order.variant.direction
				: null;
	}
	function choose(column: InventoryColumn, direction?: 'asc' | 'desc') {
		filters.order = nextInventoryOrder(filters.order as InventoryOrder, column, direction);
	}
</script>

<ActionMenu
	sheetOnMobile
	label={language.t('ui.Sort.inventory')}
	variant="toolbar"
	items={[
		{ label: language.t('ui.Card.name.A.to.Z'), onSelect: () => choose('name', 'asc') },
		{ label: language.t('ui.Card.name.Z.to.A'), onSelect: () => choose('name', 'desc') },
		{ label: language.t('ui.Set.A.to.Z'), onSelect: () => choose('set', 'asc') },
		{ label: language.t('ui.Set.Z.to.A'), onSelect: () => choose('set', 'desc') },
		{ label: language.t('ui.Newest.first'), onSelect: () => choose('newest') },
		{
			label:
				columnDirection('finish') === 'asc'
					? language.t('ui.Finish.foil.first')
					: language.t('ui.Finish.nonfoil.first'),
			onSelect: () => choose('finish')
		},
		{
			label:
				columnDirection('condition') === 'asc'
					? language.t('ui.Condition.worst.first')
					: language.t('ui.Condition.best.first'),
			onSelect: () => choose('condition')
		},
		{
			label:
				columnDirection('quantity') === 'asc'
					? language.t('ui.Quantity.most.first')
					: language.t('ui.Quantity.fewest.first'),
			onSelect: () => choose('quantity')
		}
	]}
>
	{#snippet trigger()}<ArrowUpDown size={16} aria-hidden="true" class="shrink-0" />{language.t(
			'ui.Sort'
		)}{/snippet}
</ActionMenu>
