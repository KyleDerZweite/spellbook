<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import { filterOptionLabel, MANA_COLORS } from '#lib/search/filter-options.ts';
	import GameSlotMark from '#lib/components/theme/GameSlotMark.svelte';
	import { GAME_SLOT_SHAPES, type GameSlotShape } from '#lib/theme/palette.ts';

	let {
		colors,
		showGlyphs = false
	}: {
		/** WUBRG identity codes, optionally with 'C' for colorless. */
		colors: readonly string[];
		/** Pair each pip glyph with its fixed slot shape (legends and filters). */
		showGlyphs?: boolean;
	} = $props();

	const language = useLanguage();
	const ordered = $derived(
		MANA_COLORS.map((color) => color.id).filter((id) => colors.includes(id))
	);
	const label = $derived(
		ordered
			.map((id) => {
				const option = MANA_COLORS.find((color) => color.id === id);
				return option ? filterOptionLabel(option, language.locale) : id;
			})
			.join(', ')
	);
	const shapeFor = (index: number): GameSlotShape =>
		GAME_SLOT_SHAPES[index % GAME_SLOT_SHAPES.length];
</script>

{#if ordered.length}
	<span class="identity-pips" role="img" aria-label={label}>
		{#each ordered as color, index (color)}
			{@const option = MANA_COLORS.find((entry) => entry.id === color)}
			{#if option}
				<span class="identity-pip" title={filterOptionLabel(option, language.locale)}>
					{#if showGlyphs}<GameSlotMark shape={shapeFor(index)} size={9} />{/if}
					<i class="ms ms-cost {option.msClass}" aria-hidden="true"></i>
				</span>
			{/if}
		{/each}
	</span>
{/if}

<style>
	.identity-pips {
		display: inline-flex;
		align-items: center;
		gap: 0.15rem;
		flex: none;
	}
	.identity-pip {
		display: inline-flex;
		align-items: center;
		gap: 0.1rem;
		line-height: 1;
	}
	.identity-pip .ms {
		font-size: 0.95rem;
	}
</style>
