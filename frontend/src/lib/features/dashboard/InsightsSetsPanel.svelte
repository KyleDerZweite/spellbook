<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import type {
		DashboardCatalogBreakdown,
		DashboardDistribution
	} from '@spellbook/contracts/dashboard.ts';
	import { boundedDistribution } from './format.ts';
	import { mtgSetName } from './mtg.ts';

	let {
		sets,
		catalogBreakdown
	}: {
		sets: DashboardDistribution[];
		catalogBreakdown: DashboardCatalogBreakdown | null;
	} = $props();
	const setMaximum = $derived(Math.max(1, ...sets.map((item) => item.quantity)));
	const setName = (code: string) => mtgSetName(catalogBreakdown, code);
	let failedIcons = $state<string[]>([]);
</script>

<section class="panel dashboard-surface sets">
	<header>
		<h2>{language.t('ui.Collection.by.Set')}</h2>
		<a class="view-all" href="/mtg/inventory">
			{language.t('ui.View.all')} <span aria-hidden="true">→</span>
		</a>
	</header>
	<div class="set-list">
		{#each boundedDistribution(sets, 5) as item}
			<div class="set-row">
				<span class="set-symbol" aria-hidden="true">
					{#if /^[a-z0-9]{2,8}$/i.test(item.label) && !failedIcons.includes(item.label)}<img
							src={`https://svgs.scryfall.io/sets/${encodeURIComponent(item.label.toLowerCase())}.svg`}
							alt=""
							width="32"
							height="32"
							loading="lazy"
							onerror={() => (failedIcons = [...failedIcons, item.label])}
						/>{:else}<span>{item.label.toUpperCase()}</span>{/if}
				</span>
				<a
					class="set-name"
					href={`/mtg/inventory?set=${encodeURIComponent(item.label.toLowerCase())}`}
				>
					{setName(item.label)}
				</a>
				<div
					class="track"
					role="img"
					aria-label={language.t('message.p0.p1.copies', {
						p0: String(setName(item.label)),
						p1: String(item.quantity)
					})}
				>
					<i style:width={`${(item.quantity / setMaximum) * 100}%`}></i>
				</div>
				<strong>{item.quantity.toLocaleString(language.locale)}</strong>
			</div>
		{:else}<p>{language.t('ui.No.owned.cards.yet')}</p>{/each}
	</div>
	<footer>
		<details>
			<summary>{language.t('ui.All.set.quantities')}</summary>
			<dl>
				{#each sets as item}<div>
						<dt>{setName(item.label)}</dt>
						<dd>
							{language.t('sentence.p0.copies', {
								p0: String(item.quantity.toLocaleString(language.locale))
							})}
						</dd>
					</div>{:else}<p>{language.t('ui.No.sets.yet')}</p>{/each}
			</dl>
		</details>
	</footer>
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
	strong,
	dd {
		font-variant-numeric: tabular-nums;
	}
	.set-list {
		display: grid;
		gap: 24px;
		margin-top: 32px;
	}
	.set-row {
		display: grid;
		grid-template-columns: 28px minmax(0, 1.15fr) minmax(48px, 1fr) 24px;
		gap: 12px;
		align-items: center;
		min-height: 32px;
	}
	.set-row span,
	.set-row a {
		overflow-wrap: anywhere;
	}
	.set-name {
		color: var(--color-text-primary);
		text-decoration: none;
	}
	.set-name:hover {
		color: var(--color-primary);
		text-decoration: underline;
	}
	.set-row strong {
		font-weight: 500;
	}
	.track {
		height: 22px;
		background: var(--color-chart-track);
		border-radius: 3px;
		overflow: hidden;
	}
	.track i {
		display: block;
		height: 100%;
		background: var(--color-chart-dashboard-accent);
		border-radius: 3px;
	}
	footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		margin-top: 20px;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	a {
		color: var(--color-text-secondary);
		text-decoration: none;
	}
	a:hover {
		text-decoration: underline;
	}
	details {
		position: relative;
	}
	summary {
		cursor: pointer;
		color: var(--color-text-secondary);
	}
	details dl {
		position: absolute;
		left: 0;
		bottom: 100%;
		width: 260px;
		max-width: 75vw;
		max-height: 280px;
		overflow: auto;
		z-index: 30;
		padding: 16px;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 6px;
	}
	details dl div {
		display: flex;
		justify-content: space-between;
		gap: 16px;
		padding: 4px 0;
	}
	dd {
		margin: 0;
		white-space: nowrap;
	}
	.view-all {
		display: inline-flex;
		gap: 8px;
		align-items: center;
		flex-shrink: 0;
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
		font-weight: 500;
	}
	.set-symbol {
		width: 28px;
		display: grid;
		place-items: center;
		font-size: 9px;
		color: var(--color-text-secondary);
	}
	.set-symbol img {
		width: 28px;
		height: 28px;
		object-fit: contain;
		filter: brightness(0) invert(0.85);
	}
	:global(html:not(.dark)) .set-symbol img {
		filter: brightness(0);
		opacity: 0.75;
	}
	a:focus-visible,
	summary:focus-visible {
		outline: 2px solid var(--color-chart-primary);
		outline-offset: 4px;
	}
	@media (min-width: 1150px) and (max-width: 1450px) {
		h2 {
			gap: 8px;
		}
		.set-row {
			gap: 8px;
			grid-template-columns: 24px minmax(0, 1fr) minmax(40px, 0.8fr) 22px;
		}
		.set-symbol,
		.set-symbol img {
			width: 24px;
			height: 24px;
		}
	}
	@media (max-width: 620px) {
		.panel {
			min-height: 0;
		}
	}
</style>
