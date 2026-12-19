<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import Search from '@lucide/svelte/icons/search';
	import type { Snippet } from 'svelte';

	let {
		search = $bindable(''),
		input = $bindable<HTMLInputElement | null>(null),
		toolbar = $bindable<HTMLDivElement | null>(null),
		height = $bindable(0),
		entryCount,
		copyCount,
		onEnter,
		filters,
		sort
	}: {
		search?: string;
		input?: HTMLInputElement | null;
		toolbar?: HTMLDivElement | null;
		height?: number;
		entryCount: number;
		copyCount: number;
		onEnter: () => void;
		filters: Snippet;
		sort: Snippet;
	} = $props();
</script>

<div class="inventory-toolbar" bind:this={toolbar} bind:offsetHeight={height}>
	<div class="inventory-search search-field">
		<Search size={16} aria-hidden="true" class="shrink-0" /><input
			type="search"
			bind:this={input}
			aria-label={language.t('ui.Search.inventory')}
			onkeydown={(event) => {
				if (event.key !== 'Enter') return;
				event.preventDefault();
				onEnter();
			}}
			bind:value={search}
			placeholder={language.t('ui.Search.inventory')}
			class="input"
		/>
	</div>
	{@render filters()}
	{@render sort()}
	<p class="inventory-result-count" role="status">
		{language.t(`entries.${language.plural(entryCount)}`, {
			count: language.number(entryCount)
		})} <span>·</span>
		{language.t(`cards.${language.plural(copyCount)}`, {
			count: language.number(copyCount)
		})}
	</p>
</div>

<style>
	.inventory-toolbar {
		display: grid;
		grid-template-columns: minmax(180px, 1fr) auto auto auto;
		margin-bottom: 0.5rem;
		align-items: center;
		gap: 0.75rem;
	}
	.inventory-result-count {
		color: var(--color-text-muted);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.inventory-result-count span {
		margin-inline: 0.4rem;
	}
	@media (max-width: 640px) {
		.inventory-toolbar {
			position: sticky;
			top: var(--app-header-height);
			z-index: 10;
			grid-template-columns: auto auto minmax(0, 1fr);
			gap: 0.25rem;
			padding-block: 0.375rem;
			background: var(--surface-glass);
			border-bottom: 1px solid var(--surface-glass-border);
			backdrop-filter: blur(var(--backdrop-blur));
		}
		.inventory-search {
			grid-column: 1 / -1;
		}
		.inventory-result-count {
			justify-self: end;
			white-space: normal;
			text-align: right;
			overflow-wrap: anywhere;
		}
	}
</style>
