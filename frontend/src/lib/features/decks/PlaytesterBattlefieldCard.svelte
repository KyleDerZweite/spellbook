<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import type { PlaytestCard } from '#lib/decks/playtest.ts';

	let {
		card,
		onToggleTap,
		onAdjustCounter,
		onMoveSelect
	}: {
		card: PlaytestCard;
		onToggleTap: (card: PlaytestCard) => void;
		onAdjustCounter: (card: PlaytestCard, delta: number) => void;
		onMoveSelect: (card: PlaytestCard, from: 'battlefield', event: Event) => void;
	} = $props();

	const language = useLanguage();
</script>

<div class={['bf-card-slot', card.tapped && 'is-tapped']}>
	<button
		type="button"
		class={['card-tile', card.tapped && 'tapped']}
		aria-pressed={card.tapped}
		aria-label={language.t('playtest.card.tapAria', {
			name: card.name,
			state: card.tapped ? language.t('playtest.tapped') : language.t('playtest.untapped')
		})}
		onclick={() => onToggleTap(card)}
	>
		{#if card.imageUri}
			<img src={card.imageUri} alt={card.name} loading="lazy" />
		{:else}
			<span class="card-fallback">{card.name}</span>
		{/if}
		{#if card.counters !== 0}
			<span class="counter-badge" aria-hidden="true">
				{card.counters > 0 ? `+${card.counters}` : card.counters}
			</span>
		{/if}
	</button>
	<div class="card-controls">
		<div class="mini-counter">
			<button
				type="button"
				class="mini-btn"
				aria-label={language.t('playtest.card.counterDecrease', { name: card.name })}
				onclick={() => onAdjustCounter(card, -1)}
			>
				-
			</button>
			<span class="mini-count">{card.counters}</span>
			<button
				type="button"
				class="mini-btn"
				aria-label={language.t('playtest.card.counterIncrease', { name: card.name })}
				onclick={() => onAdjustCounter(card, 1)}
			>
				+
			</button>
		</div>
		<select
			class="zone-select"
			aria-label={language.t('playtest.card.moveAria', { name: card.name })}
			onchange={(e) => onMoveSelect(card, 'battlefield', e)}
		>
			<option value="">{language.t('playtest.action.moveTo')}</option>
			<option value="hand">{language.t('playtest.action.toHand')}</option>
			<option value="graveyard">{language.t('playtest.action.toGraveyard')}</option>
			<option value="exile">{language.t('playtest.action.toExile')}</option>
			<option value="command">{language.t('playtest.action.toCommand')}</option>
			<option value="library:top">{language.t('playtest.action.toLibraryTop')}</option>
			<option value="library:bottom">{language.t('playtest.action.toLibraryBottom')}</option>
		</select>
	</div>
</div>

<style>
	.bf-card-slot {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
		width: 8.5rem;
		animation: card-enter 180ms ease-out;
		transition: margin-inline 180ms ease;
	}
	.bf-card-slot.is-tapped {
		margin-inline: 1.35rem;
	}
	.card-tile {
		position: relative;
		width: 8.5rem;
		aspect-ratio: 63 / 88;
		border-radius: 0.5rem;
		overflow: hidden;
		border: 1px solid var(--color-border);
		background: var(--color-card);
		padding: 0;
		cursor: pointer;
		transition:
			transform 180ms ease,
			box-shadow 180ms ease;
	}
	.card-tile img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.card-tile.tapped {
		transform: rotate(90deg);
	}
	.card-tile:hover,
	.card-tile:focus-visible {
		transform: translateY(-0.35rem) scale(1.04);
		box-shadow: 0 10px 22px rgb(0 0 0 / 0.3);
		z-index: 1;
	}
	.card-tile.tapped:hover,
	.card-tile.tapped:focus-visible {
		transform: rotate(90deg) scale(1.04);
	}
	.card-fallback {
		display: grid;
		place-items: center;
		width: 100%;
		height: 100%;
		padding: 0.5rem;
		text-align: center;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-primary);
	}
	.counter-badge {
		position: absolute;
		top: 0.35rem;
		right: 0.35rem;
		padding: 0.15rem 0.4rem;
		border-radius: 999px;
		background: var(--color-primary);
		color: var(--color-primary-foreground);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}
	.card-controls {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		width: 100%;
	}
	.mini-counter {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.35rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-variant-numeric: tabular-nums;
	}
	.mini-btn {
		width: 1.4rem;
		height: 1.4rem;
		border-radius: 0.25rem;
		border: 1px solid var(--color-border);
		background: var(--color-card);
		color: var(--color-text-primary);
		cursor: pointer;
	}
	.mini-btn:hover {
		background: var(--color-muted);
	}
	.mini-count {
		min-width: 1.25rem;
		text-align: center;
	}
	.zone-select {
		width: 100%;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		padding: 0.25rem 0.35rem;
		border-radius: 0.375rem;
		border: 1px solid var(--color-border);
		background: var(--color-card);
		color: var(--color-text-primary);
	}
	@keyframes card-enter {
		from {
			opacity: 0;
			transform: translateY(6px) scale(0.97);
		}
		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}
	@media (max-width: 700px) {
		.zone-select {
			font-size: var(--text-body);
			line-height: var(--text-body--line-height);
		}
	}
	@media (max-width: 600px) {
		.bf-card-slot,
		.card-tile {
			width: 7rem;
		}
		.bf-card-slot.is-tapped {
			margin-inline: 1rem;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.bf-card-slot,
		.card-tile {
			animation: none;
			transition: none;
		}
	}
</style>
