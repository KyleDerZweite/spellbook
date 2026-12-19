<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import type {
		PlaytestAction,
		PlaytestCard,
		PlaytestState,
		PlaytestZone
	} from '#lib/decks/playtest.ts';
	import { playtesterInspectedCards } from './playtester-board.ts';

	let {
		game,
		inspectedZone,
		libraryFilter = $bindable(''),
		dispatch,
		zoneLabel,
		onMoveSelect,
		onClose
	}: {
		game: PlaytestState;
		inspectedZone: 'library' | 'graveyard' | 'exile' | null;
		libraryFilter: string;
		dispatch: (action: PlaytestAction, announcement?: string) => void;
		zoneLabel: (zone: PlaytestZone) => string;
		onMoveSelect: (
			card: PlaytestCard,
			from: 'library' | 'graveyard' | 'exile',
			event: Event
		) => void;
		onClose: () => void;
	} = $props();

	const language = useLanguage();
	const inspectedCards = $derived(
		playtesterInspectedCards(game.zones, inspectedZone, libraryFilter)
	);
</script>

{#if inspectedZone}
	<section
		class="inspector-panel"
		aria-label={language.t('playtest.zone.count', {
			zone: zoneLabel(inspectedZone),
			count: game.zones[inspectedZone].length
		})}
	>
		<div class="inspector-head">
			<h3>
				{language.t('playtest.zone.count', {
					zone: zoneLabel(inspectedZone),
					count: game.zones[inspectedZone].length
				})}
			</h3>
			<div class="inspector-tools">
				{#if inspectedZone === 'library'}
					<input
						type="search"
						class="input filter-input"
						placeholder={language.t('playtest.filterLibrary')}
						aria-label={language.t('playtest.filterLibrary')}
						bind:value={libraryFilter}
					/>
				{/if}
				<Button size="sm" variant="secondary" onclick={onClose}>
					{language.t('playtest.action.close')}
				</Button>
			</div>
		</div>

		{#if inspectedCards.length === 0}
			<p class="zone-empty">{language.t('playtest.zone.empty')}</p>
		{:else}
			<ul class="inspector-list">
				{#each inspectedCards as card (card.instanceId)}
					<li class="inspector-item">
						<span class="inspector-name">{card.name}</span>
						<div class="inspector-actions">
							<Button
								size="sm"
								variant="secondary"
								onclick={() =>
									dispatch({
										type: 'moveCard',
										instanceId: card.instanceId,
										from: inspectedZone!,
										to: 'hand'
									})}
							>
								{language.t('playtest.action.toHand')}
							</Button>
							<Button
								size="sm"
								variant="secondary"
								onclick={() =>
									dispatch({
										type: 'moveCard',
										instanceId: card.instanceId,
										from: inspectedZone!,
										to: 'battlefield'
									})}
							>
								{language.t('playtest.action.toBattlefield')}
							</Button>
							<select
								class="zone-select"
								aria-label={language.t('playtest.card.moveAria', { name: card.name })}
								onchange={(e) => onMoveSelect(card, inspectedZone!, e)}
							>
								<option value="">{language.t('playtest.action.moveTo')}</option>
								{#if inspectedZone !== 'graveyard'}
									<option value="graveyard">{language.t('playtest.action.toGraveyard')}</option>
								{/if}
								{#if inspectedZone !== 'exile'}
									<option value="exile">{language.t('playtest.action.toExile')}</option>
								{/if}
								<option value="command">{language.t('playtest.action.toCommand')}</option>
								<option value="library:top">{language.t('playtest.action.toLibraryTop')}</option>
								<option value="library:bottom">
									{language.t('playtest.action.toLibraryBottom')}
								</option>
							</select>
						</div>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}

<style>
	.inspector-panel {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		min-width: 0;
	}
	h3 {
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-body);
		line-height: var(--text-body--line-height);
		font-weight: 400;
		margin: 0;
	}
	.zone-empty {
		margin: 0;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
	}
	.inspector-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.inspector-tools {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.filter-input {
		width: 14rem;
		max-width: 100%;
	}
	.inspector-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 0.4rem;
		max-height: 18rem;
		overflow-y: auto;
	}
	.inspector-item {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.45rem 0.65rem;
		border-radius: 0.5rem;
		background: var(--color-card);
		border: 1px solid var(--color-border);
	}
	.inspector-name {
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		font-weight: 500;
	}
	.inspector-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem;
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
	.inspector-actions .zone-select {
		width: auto;
	}
	@media (max-width: 700px) {
		.zone-select {
			font-size: var(--text-body);
			line-height: var(--text-body--line-height);
		}
	}
</style>
