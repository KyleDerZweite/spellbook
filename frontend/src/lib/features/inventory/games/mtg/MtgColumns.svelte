<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import {
		describeInventoryOrder,
		nextInventoryOrder,
		type InventoryColumn
	} from '#lib/mtg/inventory-view.ts';
	import type { MtgFilters } from './model.ts';

	let { filters }: { filters: MtgFilters } = $props();
	const columns: Array<{ column: Exclude<InventoryColumn, 'newest'>; label: string }> = $derived([
		{ column: 'name', label: language.t('ui.Card') },
		{ column: 'set', label: language.t('ui.Set') },
		{ column: 'finish', label: language.t('inventory.label.finish') },
		{ column: 'condition', label: language.t('inventory.label.condition') },
		{ column: 'quantity', label: language.t('ui.Quantity') }
	]);
	const sortDescription = $derived(describeInventoryOrder(filters.order, language.locale));
	function columnDirection(column: InventoryColumn) {
		return filters.order.base === column
			? filters.order.direction
			: filters.order.variant?.column === column
				? filters.order.variant.direction
				: null;
	}
</script>

<p class="sr-only" id="inventory-order" role="status">{sortDescription}</p>
<div
	class="inventory-columns"
	role="group"
	aria-label={language.t('ui.Inventory.column.sorting')}
	aria-describedby="inventory-order"
>
	{#each columns as { column, label }}
		<div class="column-header">
			<button
				type="button"
				class="column-sort"
				class:has-direction={columnDirection(column) !== null ||
					(column === 'name' && filters.order.base === 'newest')}
				aria-pressed={columnDirection(column) !== null ||
					(column === 'name' && filters.order.base === 'newest')}
				aria-label={language.t('message.Sort.by.p0.p1', {
					p0: label,
					p1: language.t(
						columnDirection(column) === 'asc'
							? 'inventory.direction.desc'
							: 'inventory.direction.asc'
					)
				})}
				onclick={() => (filters.order = nextInventoryOrder(filters.order, column))}
			>
				{column === 'name' && filters.order.base === 'newest'
					? language.t('ui.Newest')
					: label}<span class="sort-direction" aria-hidden="true">
					{columnDirection(column) === 'asc' ? '↑' : '↓'}
				</span>
			</button>
		</div>
	{/each}
	<span></span>
</div>

<style>
	.inventory-columns {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 96px 112px 96px 84px 44px;
		gap: 0.75rem;
		align-items: center;
		padding: 0 0.75rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-muted);
	}
	.inventory-columns > .column-header:nth-child(5) {
		justify-content: flex-end;
	}
	.column-header {
		display: flex;
		align-items: center;
		gap: 0.25rem;
		min-width: 0;
	}
	.column-sort {
		display: inline-flex;
		align-items: center;
		gap: 0.25rem;
		min-height: 44px;
		cursor: pointer;
		color: var(--color-text-secondary);
		white-space: nowrap;
	}
	.column-header:first-child .column-sort {
		min-width: 8ch;
		justify-content: space-between;
	}
	.column-sort:hover,
	.column-sort[aria-pressed='true'] {
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	.sort-direction {
		font-size: 0.875rem;
		width: 1ch;
		flex-shrink: 0;
		visibility: hidden;
	}
	.has-direction .sort-direction {
		visibility: visible;
	}
	@media (max-width: 1100px) {
		.inventory-columns {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem 0.5rem;
			padding-inline: 0;
		}
		.inventory-columns > span {
			display: none;
		}
	}
</style>
