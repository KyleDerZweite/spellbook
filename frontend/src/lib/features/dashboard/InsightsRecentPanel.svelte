<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import type { DashboardRecentEntry } from '@spellbook/contracts/dashboard.ts';
	import { cachedCardImage, cardImageSrc } from '#lib/cards/card-image.ts';
	import { boundedDistribution, formatTimestamp } from './format.ts';

	let { entries }: { entries: DashboardRecentEntry[] } = $props();
	const timestamp = (value: string) =>
		formatTimestamp(value, language.locale, language.t('ui.Edit.time.unavailable'));
</script>

<section class="panel dashboard-surface recent">
	<header>
		<h2>{language.t('ui.Recent.activity')}</h2>
		<a class="view-all" href="/mtg/inventory">
			{language.t('ui.View.all')} <span aria-hidden="true">→</span>
		</a>
	</header>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex (Native scrolling region needs keyboard access.) -->
	<div
		class="entries"
		role="region"
		aria-label={language.t('ui.Recent.inventory.updates')}
		tabindex="0"
	>
		{#each boundedDistribution(entries, 4) as entry}<a
				class="entry"
				href={`/mtg/inventory/${encodeURIComponent(entry.id)}`}
			>
				<div class="thumbnail">
					{#if entry.imageUri}<img
							src={cardImageSrc(entry.imageUri)}
							{@attach cachedCardImage(entry.imageUri)}
							alt=""
							width="46"
							height="64"
							loading="lazy"
						/>{:else}<span>{entry.setCode.toUpperCase()}</span>{/if}
				</div>
				<div class="entry-text">
					<span class="entry-title">{entry.name}</span><span class="entry-context">
						{language.t('message.Inventory.updated.p0.p1.p2', {
							p0: String(entry.setCode.toUpperCase()),
							p1: String(entry.quantity.toLocaleString(language.locale)),
							p2: String(entry.quantity === 1 ? language.t('unit.copy') : language.t('unit.copies'))
						})}
					</span><time
						class="entry-time"
						datetime={entry.updatedAt}
						title={timestamp(entry.updatedAt)}
					>
						{timestamp(entry.updatedAt)}
					</time>
				</div>
				<span class="chevron" aria-hidden="true">›</span>
			</a>{:else}<p>{language.t('ui.No.recent.inventory.updates')}</p>{/each}
	</div>
</section>

<style>
	.recent {
		display: flex;
		flex-direction: column;
		min-height: 0;
	}
	.recent header {
		flex-wrap: wrap;
	}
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
	.view-all {
		display: inline-flex;
		gap: 8px;
		align-items: center;
		flex-shrink: 0;
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
		font-weight: 500;
	}
	a {
		color: var(--color-text-secondary);
		text-decoration: none;
	}
	a:hover {
		text-decoration: underline;
	}
	.entries {
		display: grid;
		align-content: start;
		min-height: 0;
	}
	.entry {
		display: flex;
		gap: 12px;
		align-items: center;
		min-height: 78px;
		padding: 8px 0;
		border-bottom: 1px solid var(--color-border);
	}
	.entry:last-child {
		border: 0;
	}
	.thumbnail {
		flex: none;
		width: 46px;
		height: 64px;
		border-radius: 4px;
		overflow: hidden;
		background: var(--color-surface);
		display: grid;
		place-items: center;
		font-size: 10px;
	}
	.thumbnail img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.entry-text {
		min-width: 0;
		flex: 1;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 4px;
	}
	.entry-title {
		grid-column: 1;
		grid-row: 1;
	}
	.entry-context {
		grid-column: 1;
		grid-row: 2;
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.entry-text > span {
		display: block;
		overflow-wrap: anywhere;
	}
	.entry-time {
		grid-column: 1;
		grid-row: 3;
		align-self: center;
		color: var(--color-text-muted);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		overflow-wrap: anywhere;
	}
	.chevron {
		color: var(--color-text-muted);
		font-size: 22px;
	}
	.entries:focus-visible,
	a:focus-visible {
		outline: 2px solid var(--color-chart-primary);
		outline-offset: 4px;
	}
	@media (min-width: 1150px) {
		.recent {
			box-sizing: border-box;
			height: 480px;
		}
		.entries {
			overflow-y: auto;
			scrollbar-gutter: stable;
			padding: 4px;
		}
	}
	@media (max-width: 1149px) {
		.recent {
			min-height: 0;
		}
	}
	@media (max-width: 620px) {
		.entry-text {
			grid-template-columns: minmax(0, 1fr);
		}
		.entry-time {
			grid-column: 1;
			grid-row: 3;
		}
		.panel {
			min-height: 0;
		}
	}
</style>
