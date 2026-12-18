<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import type { MtgFilters, MtgFacets } from './model.ts';
	import { mtgSetName } from './format.ts';

	let {
		filters,
		facets
	}: {
		filters: MtgFilters;
		facets: MtgFacets;
	} = $props();
	const sets = $derived(facets.sets);
	const setProgress = $derived(facets.setProgress);
	const ownedInSet = $derived(setProgress?.ownedCanonicalCount ?? 0);
	const singleSet = $derived(filters.sets.length === 1 ? filters.sets[0] : null);
	const setName = (code: string) => mtgSetName(sets, code);
	const catalogTotal = $derived(setProgress?.catalogCanonicalCount ?? null);
</script>

{#if singleSet}
	<div class="set-progress">
		<p>
			{setName(singleSet)} <span>·</span>
			{catalogTotal !== null && catalogTotal > 0
				? language.t('message.p0.of.p1.card.names.owned', {
						p0: String(ownedInSet),
						p1: String(catalogTotal)
					})
				: language.t('message.p0.card.names.owned', { p0: String(ownedInSet) })}
			{#if catalogTotal === null || catalogTotal === 0}<span>·</span>
				{language.t('ui.Set.total.unavailable')}{/if}
		</p>
		{#if catalogTotal !== null && catalogTotal > 0}<progress
				value={Math.min(ownedInSet, catalogTotal)}
				max={catalogTotal}
				aria-label={language.t('message.p0.set.completion', {
					p0: String(setName(singleSet))
				})}
			></progress>{/if}
	</div>
{/if}

<style>
	.set-progress {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		padding-block: 0.75rem;
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.set-progress p span {
		margin: 0 0.4rem;
		color: var(--color-text-muted);
	}
	.set-progress progress {
		width: 160px;
		height: 4px;
		border: 0;
		border-radius: 4px;
		overflow: hidden;
		background: var(--color-muted);
		accent-color: var(--color-text-secondary);
	}
	.set-progress progress::-webkit-progress-bar {
		background: var(--color-muted);
	}
	.set-progress progress::-webkit-progress-value {
		background: var(--color-text-secondary);
	}
	@media (max-width: 560px) {
		.set-progress {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.5rem;
		}
		.set-progress progress {
			width: 100%;
		}
	}
</style>
