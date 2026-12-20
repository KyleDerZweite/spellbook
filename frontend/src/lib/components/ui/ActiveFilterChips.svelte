<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import { MANA_COLORS } from '#lib/search/filter-options.ts';
	import X from '@lucide/svelte/icons/x';

	export interface ActiveFilterChip {
		key: string;
		label: string;
		/** Mana color code (WUBRG/C) shown as a pip before the label. */
		color?: string;
	}

	let {
		chips,
		onRemove,
		onClear
	}: {
		chips: readonly ActiveFilterChip[];
		onRemove: (key: string) => void;
		onClear?: () => void;
	} = $props();

	const language = useLanguage();
	const MAX_VISIBLE = 6;
	let expanded = $state(false);
	const visible = $derived(expanded ? chips : chips.slice(0, MAX_VISIBLE));
	const overflow = $derived(Math.max(0, chips.length - MAX_VISIBLE));
</script>

{#if chips.length}
	<div class="active-filter-chips" class:expanded>
		{#each visible as chip (chip.key)}
			{@const mana = MANA_COLORS.find((color) => color.id === chip.color)}
			<span class="chip">
				<span class="chip-label">
					{#if mana}<i class="ms ms-cost {mana.msClass}" aria-hidden="true"></i>{/if}
					{chip.label}
				</span>
				<button
					type="button"
					class="chip-remove"
					aria-label={`${language.t('ui.Clear')}: ${chip.label}`}
					onclick={() => onRemove(chip.key)}
				>
					<X size={14} aria-hidden="true" />
				</button>
			</span>
		{/each}
		{#if overflow > 0}
			<span
				class="chip chip-overflow"
				title={chips
					.slice(MAX_VISIBLE)
					.map((c) => c.label)
					.join(', ')}
			>
				+{overflow}
			</span>
		{/if}
		{#if onClear}
			<button type="button" class="clear-all" onclick={onClear}>
				{language.t('ui.Clear.filters')}
			</button>
		{/if}
	</div>
{/if}

<style>
	.active-filter-chips {
		display: flex;
		flex-wrap: nowrap;
		align-items: center;
		gap: 0.4rem;
		max-width: 100%;
		overflow: hidden;
		margin-top: 0.5rem;
	}
	.active-filter-chips.expanded {
		flex-wrap: wrap;
		overflow: visible;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		flex: none;
		min-height: 32px;
		max-width: 16rem;
		border: 1px solid var(--color-border);
		border-radius: 0.375rem;
		background: var(--color-muted);
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.chip-label {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-width: 0;
		padding-left: 0.6rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.chip-remove {
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		flex: none;
		border-radius: 0.375rem;
		color: var(--color-text-muted);
		cursor: pointer;
	}
	.chip-remove:hover {
		background: var(--color-surface);
		color: var(--color-text-primary);
	}
	.chip-overflow {
		padding: 0 0.6rem;
		font-weight: 600;
		cursor: pointer;
	}
	.clear-all {
		flex: none;
		min-height: 32px;
		text-decoration: underline;
		text-underline-offset: 3px;
		cursor: pointer;
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
	}
</style>
