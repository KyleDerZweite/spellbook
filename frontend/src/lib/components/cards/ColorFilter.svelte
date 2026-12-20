<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import { filterOptionLabel, MANA_COLORS } from '#lib/search/filter-options.ts';
	import GameSlotMark from '#lib/components/theme/GameSlotMark.svelte';
	import { GAME_SLOT_SHAPES } from '#lib/theme/palette.ts';

	let {
		values = $bindable([]),
		counts = {},
		hint = false,
		onchange
	}: {
		/** Selected WUBRG/C codes. Matching is OR: any selected color matches. */
		values: string[];
		counts?: Partial<Record<string, number>>;
		/** Show the visible "any of these colors" mode hint. */
		hint?: boolean;
		onchange?: (values: string[]) => void;
	} = $props();

	const language = useLanguage();

	function toggle(code: string) {
		values = values.includes(code) ? values.filter((value) => value !== code) : [...values, code];
		onchange?.(values);
	}
</script>

<div class="color-filter" role="group" aria-label={language.t('ui.Colors')}>
	{#each MANA_COLORS as color, index (color.id)}
		{@const selected = values.includes(color.id)}
		<button
			type="button"
			class="color-pip"
			class:selected
			data-logic={selected ? 'OR' : 'off'}
			aria-pressed={selected}
			aria-label={filterOptionLabel(color, language.locale)}
			title={filterOptionLabel(color, language.locale)}
			onclick={() => toggle(color.id)}
		>
			<GameSlotMark shape={GAME_SLOT_SHAPES[index]} size={9} />
			<i class="ms ms-cost {color.msClass}" aria-hidden="true"></i>
			{#if counts[color.id] !== undefined}
				<span class="color-count">{counts[color.id]?.toLocaleString(language.locale)}</span>
			{/if}
		</button>
	{/each}
</div>
{#if hint}<p class="color-hint">{language.t('ui.anyOfTheseColors')}</p>{/if}

<style>
	.color-hint {
		margin-top: 0.2rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-muted);
	}
	.color-filter {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}
	.color-pip {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.2rem;
		min-width: 44px;
		min-height: 44px;
		padding: 0.3rem;
		border: 1px solid transparent;
		border-radius: var(--radius-control);
		background: transparent;
		color: var(--color-text-secondary);
		cursor: pointer;
	}
	.color-pip .ms {
		font-size: 1.35rem;
		opacity: 0.65;
	}
	.color-pip:hover {
		color: var(--color-text-primary);
	}
	.color-pip:hover .ms,
	.color-pip.selected .ms {
		opacity: 1;
	}
	.color-pip.selected {
		border-color: var(--color-primary);
		background: color-mix(in srgb, var(--color-primary) 12%, transparent);
		color: var(--color-primary);
	}
	.color-count {
		font-size: var(--text-meta);
		line-height: 1;
		font-variant-numeric: tabular-nums;
	}
</style>
