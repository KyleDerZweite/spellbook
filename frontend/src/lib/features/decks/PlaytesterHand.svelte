<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import type {
		PlaytestAction,
		PlaytestCard,
		PlaytestState,
		PlaytestZone
	} from '#lib/decks/playtest.ts';

	let {
		game,
		dispatch,
		zoneLabel,
		onMoveSelect
	}: {
		game: PlaytestState;
		dispatch: (action: PlaytestAction, announcement?: string) => void;
		zoneLabel: (zone: PlaytestZone) => string;
		onMoveSelect: (card: PlaytestCard, from: 'hand', event: Event) => void;
	} = $props();

	const language = useLanguage();
</script>

<section class="hand-panel" aria-label={language.t('playtest.zone.hand')}>
	<div class="zone-header">
		<h2>
			{language.t('playtest.zone.count', {
				zone: zoneLabel('hand'),
				count: game.zones.hand.length
			})}
		</h2>
	</div>
	{#if game.zones.hand.length === 0}
		<p class="zone-placeholder">{language.t('playtest.hand.empty')}</p>
	{:else}
		<div class="hand-row">
			{#each game.zones.hand as card (card.instanceId)}
				<div class="hand-card-slot">
					<button
						type="button"
						class="card-tile hand-tile"
						aria-label={game.pendingMulliganBottom > 0
							? `${language.t('playtest.action.putOnBottom')}: ${card.name}`
							: language.t('playtest.card.playAria', { name: card.name })}
						onclick={() =>
							game.pendingMulliganBottom > 0
								? dispatch({ type: 'mulliganBottom', instanceId: card.instanceId })
								: dispatch({
										type: 'moveCard',
										instanceId: card.instanceId,
										from: 'hand',
										to: 'battlefield'
									})}
					>
						{#if card.imageUri}
							<img src={card.imageUri} alt={card.name} loading="lazy" />
						{:else}
							<span class="card-fallback">{card.name}</span>
						{/if}
					</button>
					<div class="card-controls">
						{#if game.pendingMulliganBottom > 0}
							<Button
								size="sm"
								onclick={() => dispatch({ type: 'mulliganBottom', instanceId: card.instanceId })}
							>
								{language.t('playtest.action.putOnBottom')}
							</Button>
						{/if}
						<select
							class="zone-select"
							aria-label={language.t('playtest.card.moveAria', { name: card.name })}
							onchange={(e) => onMoveSelect(card, 'hand', e)}
						>
							<option value="">{language.t('playtest.action.moveTo')}</option>
							<option value="battlefield">{language.t('playtest.action.toBattlefield')}</option>
							<option value="graveyard">{language.t('playtest.action.toGraveyard')}</option>
							<option value="exile">{language.t('playtest.action.toExile')}</option>
							<option value="command">{language.t('playtest.action.toCommand')}</option>
							<option value="library:top">{language.t('playtest.action.toLibraryTop')}</option>
							<option value="library:bottom">
								{language.t('playtest.action.toLibraryBottom')}
							</option>
						</select>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</section>

<style>
	.hand-panel {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		min-width: 0;
	}
	h2 {
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-section-title);
		line-height: var(--text-section-title--line-height);
		font-weight: 400;
		margin: 0;
	}
	.zone-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.zone-placeholder {
		margin: 0;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
	}
	.hand-row {
		display: flex;
		flex-wrap: wrap;
		gap: 0.85rem;
		align-items: flex-start;
	}
	.hand-card-slot {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.4rem;
		width: 8.5rem;
		animation: card-enter 180ms ease-out;
		transition: margin-inline 180ms ease;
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
	.hand-tile:hover,
	.hand-tile:focus-visible {
		transform: translateY(-0.35rem);
		box-shadow: 0 8px 18px rgb(0 0 0 / 0.25);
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
	.card-controls {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		width: 100%;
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
		.hand-card-slot,
		.card-tile {
			width: 7rem;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.hand-card-slot,
		.card-tile {
			animation: none;
			transition: none;
		}
	}
</style>
