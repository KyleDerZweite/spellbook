<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import X from '@lucide/svelte/icons/x';
	import type { MtgFacets, MtgFilters } from './model.ts';
	import { mtgFinishLabel, mtgSetName } from './format.ts';

	let {
		filters,
		facets,
		onEdit
	}: {
		filters: MtgFilters;
		facets: MtgFacets;
		onEdit: (field: string, event: MouseEvent) => void;
	} = $props();
	const setName = (code: string) => mtgSetName(facets.sets, code);
	const finishLabel = (finish: string) => mtgFinishLabel(language, finish);
	function clearFilters() {
		filters.search = '';
		filters.sets = [];
		filters.finish = 'all';
		filters.condition = 'all';
	}
</script>

<div class="active-filters">
	{#each filters.sets as code (code)}
		<div class="filter-chip">
			<button
				type="button"
				class="filter-chip-edit"
				onclick={(event) => onEdit('set', event)}
				aria-label={language.t('message.Edit.set.filter.p0', { p0: String(setName(code)) })}
			>
				{language.t('ui.Set')}
				{setName(code)}
			</button><button
				type="button"
				class="filter-chip-remove"
				aria-label={language.t('message.Clear.set.filter.p0', { p0: String(setName(code)) })}
				onclick={() => (filters.sets = filters.sets.filter((value) => value !== code))}
			>
				<X size={20} aria-hidden="true" />
			</button>
		</div>
	{/each}
	{#if filters.finish !== 'all'}<div class="filter-chip">
			<button type="button" class="filter-chip-edit" onclick={(event) => onEdit('finish', event)}>
				{language.t('ui.Finish')}
				{finishLabel(filters.finish)}
			</button><button
				type="button"
				class="filter-chip-remove"
				aria-label={language.t('message.Clear.finish.filter.p0', {
					p0: finishLabel(filters.finish)
				})}
				onclick={() => (filters.finish = 'all')}
			>
				<X size={20} aria-hidden="true" />
			</button>
		</div>{/if}
	{#if filters.condition !== 'all'}<div class="filter-chip">
			<button
				type="button"
				class="filter-chip-edit"
				onclick={(event) => onEdit('condition', event)}
			>
				{language.t('ui.Condition')}
				{filters.condition}
			</button><button
				type="button"
				class="filter-chip-remove"
				aria-label={language.t('message.Clear.condition.filter.p0', {
					p0: String(filters.condition)
				})}
				onclick={() => (filters.condition = 'all')}
			>
				<X size={20} aria-hidden="true" />
			</button>
		</div>{/if}
	<button type="button" class="clear-filters" onclick={clearFilters}>
		{language.t('ui.Clear.filters')}
	</button>
</div>

<style>
	.active-filters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.5rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.filter-chip {
		display: inline-flex;
		align-items: center;
		min-width: 0;
		max-width: 100%;
		border-radius: 0.375rem;
		background: var(--color-muted);
		color: var(--color-text-secondary);
	}
	.filter-chip-edit {
		min-height: 40px;
		min-width: 0;
		padding-left: 0.75rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		cursor: pointer;
		text-align: left;
	}
	.filter-chip-edit:hover {
		color: var(--color-text-primary);
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.filter-chip-remove {
		display: grid;
		place-items: center;
		width: 40px;
		min-height: 40px;
		flex-shrink: 0;
		cursor: pointer;
		border-radius: 0.375rem;
		color: var(--color-text-muted);
		font-size: 1rem;
	}
	.filter-chip-remove:hover {
		background: var(--color-surface);
		color: var(--color-text-primary);
	}
	.clear-filters {
		min-height: 44px;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
		color: var(--color-text-secondary);
	}
	@media (max-width: 560px) {
		.filter-chip-edit,
		.filter-chip-remove {
			min-height: 44px;
		}
		.filter-chip-remove {
			width: 44px;
		}
	}
</style>
