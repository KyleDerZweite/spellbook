<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import type { DashboardCatalogBreakdown } from '@spellbook/contracts/dashboard.ts';
	import ProportionChart from '#lib/components/charts/ProportionChart.svelte';
	import { cardTypeSymbol } from '#lib/mtg/type-symbol.ts';
	import { CARD_TYPES } from '#lib/search/filter-options.ts';
	import { formatShare } from './format.ts';
	import {
		mtgCategoryMessageKey,
		mtgTypeDistributions,
		mtgTypeSymbol,
		visibleMtgTypes
	} from './mtg.ts';

	let { catalogBreakdown }: { catalogBreakdown: DashboardCatalogBreakdown | null } = $props();
	const types = $derived(mtgTypeDistributions(catalogBreakdown));
	const typeTotal = $derived(types.reduce((sum, item) => sum + item.value, 0));
	const visibleTypes = $derived(visibleMtgTypes(types));
	const percent = (value: number, total: number) => formatShare(value, total, language.locale);
	const categoryLabel = (kind: 'type' | 'color', id: string) =>
		language.t(mtgCategoryMessageKey(kind, id));
</script>

<section class="panel dashboard-surface">
	<header><h2>{language.t('ui.Card.Types')}</h2></header>
	{#if !catalogBreakdown}<p>{language.t('ui.Catalog.breakdown.unavailable')}</p>{:else}
		<div class="type-layout">
			<div class="donut">
				<ProportionChart
					label={language.t('ui.Physical.copies.by.exclusive.primary.card.type')}
					kind="ring"
					items={[...visibleTypes, ...types.filter((item) => item.value === 0)].map((item) => ({
						...item,
						label: categoryLabel('type', item.label)
					}))}
				>
					{#snippet center()}<strong class="total">
							{typeTotal.toLocaleString(language.locale)}
						</strong><span class="center-label">{language.t('ui.copies')}</span>{/snippet}
				</ProportionChart>
			</div>
			<dl class="legend">
				{#each visibleTypes as item}
					{@const symbol = cardTypeSymbol(item.label)}
					{@const typeGlyph = mtgTypeSymbol(item.label)}
					<div
						title={language.t('message.p0.p1.copies', {
							p0: String(item.label),
							p1: String(item.value)
						})}
					>
						<dt>
							{#if symbol}<i class={`ms ms-${symbol}`} style:color={item.color} aria-hidden="true"
								></i>{:else if typeGlyph}<i
									class={`ms ms-${typeGlyph}`}
									style:color={item.color}
									aria-hidden="true"
								></i>{:else}<i class="type-swatch" style:background={item.color} aria-hidden="true"
								></i>{/if}{#if CARD_TYPES.some((type) => type.id === item.label)}<a
									class="type-link"
									href={`/mtg/inventory?type=${encodeURIComponent(item.label)}`}
								>
									{categoryLabel('type', item.label)}
								</a>{:else}{categoryLabel('type', item.label)}{/if}
						</dt>
						<dd>
							<span class="sr-only">
								{language.t('sentence.p0.copies', { p0: String(item.value) })}
							</span>{percent(item.value, typeTotal)}
						</dd>
					</div>{/each}
			</dl>
		</div>
		{#if !typeTotal}<p>{language.t('ui.No.owned.cards.yet')}</p>{/if}
	{/if}
</section>

<style>
	.panel {
		min-width: 0;
		min-height: 414px;
		padding: 24px 16px;
		border-radius: 10px;
		color: var(--color-text-primary);
		font-family: var(--font-interface);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		font-weight: 400;
	}
	header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		margin-bottom: 24px;
	}
	h2 {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 0;
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-section-title);
		line-height: var(--text-section-title--line-height);
		font-weight: 400;
	}
	p {
		color: var(--color-text-muted);
	}
	.type-link {
		color: inherit;
		text-decoration: none;
	}
	.type-link:hover {
		color: var(--color-primary);
		text-decoration: underline;
	}
	strong,
	dd {
		font-variant-numeric: tabular-nums;
	}
	dd {
		margin: 0;
		white-space: nowrap;
	}
	.type-layout {
		display: flex;
		align-items: center;
		gap: 16px;
		height: 300px;
	}
	.donut {
		flex: 1.45;
		min-width: 0;
	}
	.donut :global(.proportion-ring) {
		width: 100%;
		height: auto;
		aspect-ratio: 1;
	}
	.total {
		font-size: 32px;
		font-weight: 500;
	}
	.center-label {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
	}
	.legend {
		flex: 1;
		margin: 0;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.legend div {
		display: flex;
		justify-content: space-between;
		gap: 8px;
		padding: 4px 0;
	}
	.legend dt {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.legend .type-swatch {
		width: 9px;
		height: 9px;
		border-radius: 3px;
		flex: none;
	}
	.legend .ms {
		width: 16px;
		font-size: 14px;
		text-align: center;
		flex: none;
	}
	@media (min-width: 1150px) and (max-width: 1450px) {
		.type-layout {
			flex-direction: column;
			gap: 8px;
			height: auto;
		}
		.donut {
			width: 150px;
			flex: none;
		}
		.legend {
			width: 100%;
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 0 10px;
			font-size: var(--text-meta);
			line-height: var(--text-meta--line-height);
		}
		.legend div {
			padding: 3px 0;
		}
	}
	@media (max-width: 620px) {
		.panel {
			min-height: 0;
		}
		.type-layout {
			height: auto;
			min-height: 260px;
		}
	}
</style>
