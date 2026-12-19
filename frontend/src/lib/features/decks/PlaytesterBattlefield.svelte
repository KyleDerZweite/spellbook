<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import type { PlaytestAction, PlaytestCard, PlaytestState } from '#lib/decks/playtest.ts';
	import PlaytesterBattlefieldCard from './PlaytesterBattlefieldCard.svelte';
	import { playtesterBattlefieldGroups } from './playtester-board.ts';

	let {
		game,
		dispatch,
		zoneLabel,
		onMoveSelect
	}: {
		game: PlaytestState;
		dispatch: (action: PlaytestAction, announcement?: string) => void;
		zoneLabel: (zone: 'battlefield') => string;
		onMoveSelect: (card: PlaytestCard, from: 'battlefield', event: Event) => void;
	} = $props();

	const language = useLanguage();
	const groups = $derived(playtesterBattlefieldGroups(game.zones));
</script>

<section class="battlefield-panel" aria-label={language.t('playtest.zone.battlefield')}>
	<div class="zone-header">
		<h2>
			{language.t('playtest.zone.count', {
				zone: zoneLabel('battlefield'),
				count: game.zones.battlefield.length
			})}
		</h2>
	</div>

	{#if game.zones.battlefield.length === 0}
		<p class="zone-placeholder">{language.t('playtest.battlefield.empty')}</p>
	{:else}
		{#if groups.permanents.length > 0}
			<div class="battlefield-row">
				<span class="row-label">{language.t('playtest.battlefield.permanents')}</span>
				<div class="card-grid">
					{#each groups.permanents as card (card.instanceId)}
						<PlaytesterBattlefieldCard
							{card}
							onToggleTap={(entry) => dispatch({ type: 'toggleTap', instanceId: entry.instanceId })}
							onAdjustCounter={(entry, delta) =>
								dispatch({ type: 'adjustCardCounter', instanceId: entry.instanceId, delta })}
							{onMoveSelect}
						/>
					{/each}
				</div>
			</div>
		{/if}

		{#if groups.lands.length > 0}
			<div class="battlefield-row lands-row">
				<span class="row-label">{language.t('playtest.battlefield.lands')}</span>
				<div class="card-grid">
					{#each groups.lands as card (card.instanceId)}
						<PlaytesterBattlefieldCard
							{card}
							onToggleTap={(entry) => dispatch({ type: 'toggleTap', instanceId: entry.instanceId })}
							onAdjustCounter={(entry, delta) =>
								dispatch({ type: 'adjustCardCounter', instanceId: entry.instanceId, delta })}
							{onMoveSelect}
						/>
					{/each}
				</div>
			</div>
		{/if}
	{/if}
</section>

<style>
	.battlefield-panel {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		min-width: 0;
		min-height: 22rem;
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
	.battlefield-row {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.lands-row {
		padding-top: 0.75rem;
		border-top: 1px dashed var(--color-border);
	}
	.row-label {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--color-text-secondary);
	}
	.card-grid {
		display: flex;
		flex-wrap: wrap;
		gap: 0.85rem;
		align-items: flex-start;
	}
</style>
