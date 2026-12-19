<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import type {
		PlaytestAction,
		PlaytestCard,
		PlaytestState,
		PlaytestZone
	} from '#lib/decks/playtest.ts';
	import { playtesterZoneTop } from './playtester-board.ts';

	let {
		game,
		dispatch,
		inspectedZone,
		zoneLabel,
		onDrawOne,
		onMillOne,
		onToggleInspect,
		onMoveSelect
	}: {
		game: PlaytestState;
		dispatch: (action: PlaytestAction, announcement?: string) => void;
		inspectedZone: 'library' | 'graveyard' | 'exile' | null;
		zoneLabel: (zone: PlaytestZone) => string;
		onDrawOne: () => void;
		onMillOne: () => void;
		onToggleInspect: (zone: 'library' | 'graveyard' | 'exile') => void;
		onMoveSelect: (card: PlaytestCard, from: PlaytestZone, event: Event) => void;
	} = $props();

	const language = useLanguage();
	const graveyardTop = $derived(playtesterZoneTop(game.zones.graveyard));
	const exileTop = $derived(playtesterZoneTop(game.zones.exile));
</script>

<aside class="zones-sidebar" aria-label={language.t('playtest.zone.library')}>
	<div class="zone-box">
		<div class="zone-box-head">
			<h3>
				{language.t('playtest.zone.count', {
					zone: zoneLabel('library'),
					count: game.zones.library.length
				})}
			</h3>
		</div>
		<div class="zone-box-actions">
			<Button size="sm" disabled={game.zones.library.length === 0} onclick={onDrawOne}>
				{language.t('playtest.draw')}
			</Button>
			<Button
				size="sm"
				variant="secondary"
				disabled={game.zones.library.length === 0}
				onclick={onMillOne}
			>
				{language.t('playtest.action.mill')}
			</Button>
			<Button
				size="sm"
				variant={inspectedZone === 'library' ? 'default' : 'secondary'}
				onclick={() => onToggleInspect('library')}
			>
				{language.t('playtest.action.inspect')}
			</Button>
		</div>
	</div>

	<div class="zone-box">
		<div class="zone-box-head">
			<h3>
				{language.t('playtest.zone.count', {
					zone: zoneLabel('command'),
					count: game.zones.command.length
				})}
			</h3>
		</div>
		{#if game.zones.command.length === 0}
			<p class="zone-empty">{language.t('playtest.zone.empty')}</p>
		{:else}
			<div class="command-list">
				{#each game.zones.command as card (card.instanceId)}
					<div class="command-card">
						<button
							type="button"
							class="card-tile compact-tile"
							aria-label={language.t('playtest.card.playAria', { name: card.name })}
							onclick={() =>
								dispatch({
									type: 'moveCard',
									instanceId: card.instanceId,
									from: 'command',
									to: 'battlefield'
								})}
						>
							{#if card.imageUri}
								<img src={card.imageUri} alt={card.name} loading="lazy" />
							{:else}
								<span class="card-fallback">{card.name}</span>
							{/if}
						</button>
						<select
							class="zone-select"
							aria-label={language.t('playtest.card.moveAria', { name: card.name })}
							onchange={(e) => onMoveSelect(card, 'command', e)}
						>
							<option value="">{language.t('playtest.action.moveTo')}</option>
							<option value="battlefield">{language.t('playtest.action.toBattlefield')}</option>
							<option value="hand">{language.t('playtest.action.toHand')}</option>
							<option value="graveyard">{language.t('playtest.action.toGraveyard')}</option>
							<option value="exile">{language.t('playtest.action.toExile')}</option>
							<option value="library:top">{language.t('playtest.action.toLibraryTop')}</option>
							<option value="library:bottom">
								{language.t('playtest.action.toLibraryBottom')}
							</option>
						</select>
					</div>
				{/each}
			</div>
		{/if}
	</div>

	<div class="zone-box">
		<div class="zone-box-head">
			<h3>
				{language.t('playtest.zone.count', {
					zone: zoneLabel('graveyard'),
					count: game.zones.graveyard.length
				})}
			</h3>
			<Button
				size="sm"
				variant={inspectedZone === 'graveyard' ? 'default' : 'secondary'}
				onclick={() => onToggleInspect('graveyard')}
			>
				{language.t('playtest.action.inspect')}
			</Button>
		</div>
		{#if graveyardTop}
			<p class="pile-top">
				{#if graveyardTop.imageUri}<img
						class="pile-thumb"
						src={graveyardTop.imageUri}
						alt=""
						loading="lazy"
					/>{/if}
				<span>{graveyardTop.name}</span>
			</p>
		{:else}
			<p class="zone-empty">{language.t('playtest.zone.empty')}</p>
		{/if}
	</div>

	<div class="zone-box">
		<div class="zone-box-head">
			<h3>
				{language.t('playtest.zone.count', {
					zone: zoneLabel('exile'),
					count: game.zones.exile.length
				})}
			</h3>
			<Button
				size="sm"
				variant={inspectedZone === 'exile' ? 'default' : 'secondary'}
				onclick={() => onToggleInspect('exile')}
			>
				{language.t('playtest.action.inspect')}
			</Button>
		</div>
		{#if exileTop}
			<p class="pile-top">
				{#if exileTop.imageUri}<img
						class="pile-thumb"
						src={exileTop.imageUri}
						alt=""
						loading="lazy"
					/>{/if}
				<span>{exileTop.name}</span>
			</p>
		{:else}
			<p class="zone-empty">{language.t('playtest.zone.empty')}</p>
		{/if}
	</div>
</aside>

<style>
	.zones-sidebar {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.zone-box {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		padding: 0.75rem;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.zone-box-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}
	h3 {
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-body);
		line-height: var(--text-body--line-height);
		font-weight: 400;
		margin: 0;
	}
	.zone-box-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
	}
	.command-list {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.command-card {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.35rem;
		width: 6.5rem;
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
	.compact-tile {
		width: 6.5rem;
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
	.pile-top {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.pile-thumb {
		width: 1.8rem;
		aspect-ratio: 63 / 88;
		object-fit: cover;
		border-radius: 0.25rem;
		border: 1px solid var(--color-border);
		flex: none;
	}
	.zone-empty,
	.pile-top {
		margin: 0;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
	}
	.pile-top {
		color: var(--color-text-primary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	@media (max-width: 700px) {
		.zone-select {
			font-size: var(--text-body);
			line-height: var(--text-body--line-height);
		}
	}
	@media (max-width: 600px) {
		.card-tile {
			width: 7rem;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.card-tile {
			animation: none;
			transition: none;
		}
	}
</style>
