<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import type { DashboardSummary } from '@spellbook/contracts/dashboard.ts';
	import { formatShare } from './format.ts';
	import { mtgCategoryMessageKey, mtgManaColor, mtgManaSymbol, visibleMtgColors } from './mtg.ts';

	let { dashboard }: { dashboard: DashboardSummary } = $props();
	const colors = $derived(dashboard.catalogBreakdown?.colorIdentity ?? []);
	const colorMaximum = $derived(Math.max(1, ...colors.map((item) => item.quantity)));
	const visibleColors = $derived(visibleMtgColors(colors));
	let inspected = $state<string | null>(null);
	let colorRoot: HTMLDivElement | undefined = $state();
	let pinned = $state(false);
	const active = $derived(colors.find((item) => item.label === inspected));
	const COLOR_CODES: Record<string, string> = {
		White: 'W',
		Blue: 'U',
		Black: 'B',
		Red: 'R',
		Green: 'G',
		Colorless: 'C'
	};
	const activeHref = $derived(
		active && COLOR_CODES[active.label] ? `/mtg/inventory?color=${COLOR_CODES[active.label]}` : null
	);
	const percent = (value: number, total: number) => formatShare(value, total, language.locale);
	const categoryLabel = (kind: 'type' | 'color', id: string) =>
		language.t(mtgCategoryMessageKey(kind, id));
	function clearInspection() {
		inspected = null;
		pinned = false;
	}
</script>

<svelte:window
	onkeydown={(event) => {
		if (event.key === 'Escape') clearInspection();
	}}
	onpointerdown={(event) => {
		if (event.target instanceof Node && colorRoot && !colorRoot.contains(event.target))
			clearInspection();
	}}
/>

<section class="panel dashboard-surface">
	<header><h2>{language.t('ui.Mana.Color.Identity')}</h2></header>
	{#if !dashboard.catalogBreakdown}<p>{language.t('ui.Catalog.breakdown.unavailable')}</p>{:else}
		<div
			bind:this={colorRoot}
			class="color-chart"
			onfocusout={(event) => {
				if (
					!pinned &&
					!(event.relatedTarget instanceof Node && colorRoot?.contains(event.relatedTarget))
				)
					clearInspection();
			}}
			onpointerleave={() => {
				if (!pinned && !colorRoot?.contains(document.activeElement)) inspected = null;
			}}
			role="group"
			aria-label={language.t('ui.Physical.copies.by.color.identity')}
		>
			<div class="columns">
				{#each visibleColors as item}<button
						type="button"
						aria-label={language.t('message.p0.p1.copies.p2', {
							p0: String(item.label),
							p1: String(item.quantity),
							p2: String(percent(item.quantity, dashboard.totals.total))
						})}
						aria-pressed={pinned && inspected === item.label}
						title={language.t('message.p0.p1.copies', {
							p0: String(item.label),
							p1: String(item.quantity)
						})}
						onpointerenter={() => {
							if (!pinned) inspected = item.label;
						}}
						onfocus={() => {
							inspected = item.label;
							pinned = false;
						}}
						onclick={() => {
							if (pinned && inspected === item.label) clearInspection();
							else {
								inspected = item.label;
								pinned = true;
							}
						}}
					>
						<span class="plot">
							<i
								style:height={`${(item.quantity / colorMaximum) * 100}%`}
								style:background={mtgManaColor(item.label)}
							></i>
						</span>
						<span class="mana" aria-hidden="true">
							{#if mtgManaSymbol(item.label)}<i
									class={`ms ms-${mtgManaSymbol(item.label)}`}
									class:ms-cost={item.label !== 'Multicolor'}
								></i>{:else}?{/if}
						</span><strong>{item.quantity.toLocaleString(language.locale)}</strong>
					</button>{/each}
			</div>
			<p class="inspection" aria-live="polite">
				{#if active}{categoryLabel('color', active.label)} · {active.quantity.toLocaleString(
						language.locale
					)}
					{language.t('ui.copies')}
					{percent(active.quantity, dashboard.totals.total)}
					{#if activeHref}
						<a class="inventory-link" href={activeHref}>
							{language.t('dashboard.viewInInventory')} <span aria-hidden="true">→</span>
						</a>
					{/if}{:else}<span class="sr-only">
						{language.t('ui.Select.a.color.to.inspect')}
					</span>{/if}
			</p>
		</div>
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
	strong {
		font-variant-numeric: tabular-nums;
	}
	.color-chart {
		padding-top: 16px;
	}
	.columns {
		display: flex;
		gap: 8px;
		background: repeating-linear-gradient(
			to top,
			transparent 0,
			transparent 49px,
			var(--color-border) 50px
		);
	}
	.columns button {
		display: grid;
		grid-template-rows: 190px 28px 22px;
		justify-items: center;
		gap: 8px;
		min-width: 0;
		flex: 1;
		border: 0;
		padding: 0;
		background: transparent;
		color: var(--color-text-primary);
		cursor: pointer;
		font-family: var(--font-interface);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-weight: 400;
	}
	.plot {
		display: flex;
		align-items: end;
		justify-content: center;
		width: 100%;
		background: repeating-linear-gradient(
			to top,
			transparent 0,
			transparent 49px,
			var(--color-border) 50px
		);
		border-bottom: 1px solid var(--color-border);
	}
	.plot i {
		display: block;
		width: 86%;
		border-radius: 3px 3px 0 0;
	}
	.mana {
		display: grid;
		place-items: center;
		font-size: 21px;
	}
	.columns strong {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-weight: 400;
	}
	.inventory-link {
		margin-left: 0.5rem;
		color: var(--color-primary);
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
	}
	.inventory-link:hover {
		text-decoration: underline;
	}
	.inspection {
		min-height: 16px;
		margin: 8px 0 0;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		text-align: center;
	}
	button:focus-visible {
		outline: 2px solid var(--color-chart-primary);
		outline-offset: 4px;
	}
	@media (max-width: 620px) {
		.panel {
			min-height: 0;
		}
	}
</style>
