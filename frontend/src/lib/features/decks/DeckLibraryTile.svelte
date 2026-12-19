<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import Layers from '@lucide/svelte/icons/layers';
	import OwnershipProgress from '#lib/components/decks/OwnershipProgress.svelte';
	import ColorIdentityPips from '#lib/components/cards/ColorIdentityPips.svelte';
	import { cachedCardImage, cardImageSrc } from '#lib/cards/card-image.ts';
	import type { DeckLibraryItem } from '@spellbook/contracts/deck-library.ts';

	let {
		item,
		index,
		virtual,
		top,
		left,
		width,
		offscreen,
		selected,
		selectingForExport,
		analysisUnavailable,
		atSelectionLimit,
		href,
		measure,
		onToggleSelection,
		onFocus,
		onBlur
	}: {
		item: DeckLibraryItem;
		index: number;
		virtual: boolean;
		top: number;
		left: number;
		width: number;
		offscreen: boolean;
		selected: boolean;
		selectingForExport: boolean;
		analysisUnavailable: boolean;
		atSelectionLimit: boolean;
		href: string;
		measure: (
			node: HTMLElement,
			item: DeckLibraryItem
		) => { update(item: DeckLibraryItem): void; destroy(): void };
		onToggleSelection: (id: string) => void;
		onFocus: (index: number, item: DeckLibraryItem, event: FocusEvent) => void;
		onBlur: () => void;
	} = $props();

	const language = useLanguage();
</script>

<a
	class="library-card"
	class:selected={selectingForExport && selected}
	title={item.name}
	class:virtual-tile={virtual}
	class:retained-outside={virtual && offscreen}
	style:top={virtual ? `${top}px` : undefined}
	style:left={virtual ? `${left}px` : undefined}
	style:width={virtual ? `${width}px` : undefined}
	{href}
	data-library-id={item.id}
	use:measure={item}
	onclick={(event) => {
		if (selectingForExport && !analysisUnavailable) {
			event.preventDefault();
			onToggleSelection(item.id);
		}
	}}
	onfocus={(event) => onFocus(index, item, event)}
	onblur={onBlur}
>
	<div class="library-cover">
		{#if item.imageUri}<img
				src={cardImageSrc(item.imageUri)}
				{@attach cachedCardImage(item.imageUri)}
				alt=""
				loading="lazy"
				width="488"
				height="680"
			/>{:else}<div class="library-placeholder" aria-hidden="true">
				<Layers size={40} strokeWidth={1.4} aria-hidden="true" />
			</div>{/if}
	</div>
	<div class="deck-name">
		{#if selectingForExport && !analysisUnavailable}
			<input
				type="checkbox"
				class="deck-select-checkbox"
				checked={selected}
				disabled={atSelectionLimit && !selected}
				aria-label={language.t('missingExport.selectDeckAria', { name: item.name })}
				onclick={(event) => {
					event.stopPropagation();
					onToggleSelection(item.id);
				}}
			/>
		{/if}
		<strong>{item.name}</strong>
		{#if item.assembled}<span class="assembled-badge">{language.t('deck.assembled')}</span>{/if}
	</div>
	<span class="deck-format">
		<i
			class={`ms ms-${item.format.toLowerCase() === 'commander' ? 'commander' : 'deck'}`}
			aria-hidden="true"
		></i>{item.format}
		<ColorIdentityPips colors={item.colorIdentity ?? []} />
	</span>
	<span class="deck-quantity">
		{item.quantity.toLocaleString(language.locale)}<span>
			{language.t('sentence.p0.cards', { p0: String(' ') })}
		</span>
	</span>
	{#if item.availability}<OwnershipProgress {...item.availability} />
		{#if item.availability.conflict > 0}<span class="library-conflict">
				{language.t('deck.allocation.conflict.short', {
					count: item.availability.conflict.toLocaleString(language.locale)
				})}
			</span>{:else if item.availability.inOtherDecks > 0}<span class="library-in-other">
				{language.t('deck.allocation.inOtherDecks.short', {
					count: item.availability.inOtherDecks.toLocaleString(language.locale)
				})}
			</span>{/if}{/if}
	<small class="deck-edited">
		{language.t('ui.Edited')}
		{new Date(item.updatedAt).toLocaleDateString('en-GB')}
	</small>
</a>

<style>
	:global(.compact) .library-card {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 2fr);
		align-items: center;
	}
	:global(.compact) .library-cover,
	:global(.compact) .deck-edited {
		display: none;
	}
	:global(.compact) .deck-name {
		grid-row: span 2;
	}
	:global(.compact) .library-card :global(.ownership) {
		grid-column: 3;
		grid-row: 1 / span 2;
	}
	.library-card {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		min-width: 0;
		box-sizing: border-box;
		padding: 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		background: var(--color-surface);
		color: var(--color-text-primary);
		text-decoration: none;
	}
	.library-card:hover,
	.library-card:focus-visible,
	.library-card.selected {
		border-color: var(--color-accent);
	}
	.library-card.selected {
		box-shadow: 0 0 0 2px var(--color-accent);
	}
	.deck-select-checkbox {
		flex: 0 0 auto;
		margin-top: 0.2rem;
	}
	.library-card:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
	.library-card:hover strong {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.library-cover img,
	.library-placeholder {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 63 / 88;
		object-fit: contain;
		border-radius: 0.5rem;
	}
	.library-placeholder {
		display: grid;
		place-items: center;
		background: var(--color-card);
		color: var(--color-text-muted);
	}
	.deck-name {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		min-width: 0;
	}
	.library-card strong {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		min-height: 2.6rem;
		overflow: hidden;
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-body);
		line-height: var(--text-body--line-height);
		font-weight: 400;
		overflow-wrap: anywhere;
	}
	.deck-format,
	.deck-quantity,
	.deck-edited {
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-variant-numeric: tabular-nums;
	}
	.deck-format {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		overflow-wrap: anywhere;
	}
	.deck-format .ms {
		color: var(--color-role-commander);
	}
	.deck-edited {
		color: var(--color-text-muted);
		margin-top: auto;
	}
	.assembled-badge {
		display: inline-block;
		margin-left: 0.375rem;
		padding: 0.0625rem 0.375rem;
		border-radius: 999px;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-weight: 500;
		color: var(--color-text-primary);
		vertical-align: middle;
	}
	.library-conflict,
	.library-in-other {
		display: block;
		margin-top: 0.25rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-weight: 500;
	}
	.library-conflict {
		color: var(--color-destructive);
	}
	.library-in-other {
		color: var(--color-warning);
	}
	.virtual-tile {
		position: absolute;
	}
	.virtual-tile.retained-outside {
		width: 1px !important;
		height: 1px;
		overflow: hidden;
		clip-path: inset(100%);
	}
	@media (max-width: 480px) {
		:global(.compact) .library-card {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
		:global(.compact) .deck-name {
			grid-column: 1 / -1;
			grid-row: auto;
		}
		:global(.compact) .library-card :global(.ownership) {
			grid-column: 1 / -1;
			grid-row: auto;
		}
	}
</style>
