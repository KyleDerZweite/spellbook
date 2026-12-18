<script lang="ts">
	import { onMount } from 'svelte';
	import { useLanguage } from '#lib/i18n/context.ts';
	import { pluralKey, translate, type MessageKey } from '#lib/i18n/messages.ts';
	import type { CardDocument } from '@spellbook/contracts/catalog.ts';
	import type { Deck, DeckCard } from '@spellbook/contracts/decks.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import PlaytesterHelper from '#lib/components/decks/PlaytesterHelper.svelte';
	import {
		createPlaytestState,
		playtestReducer,
		type PlaytestAction,
		type PlaytestCard,
		type PlaytestPhase,
		type PlaytestState,
		type PlaytestZone
	} from '#lib/decks/playtest.ts';
	import PlaytesterControlStrip from '#lib/features/decks/PlaytesterControlStrip.svelte';
	import PlaytesterPhaseBar from '#lib/features/decks/PlaytesterPhaseBar.svelte';
	import PlaytesterBattlefield from '#lib/features/decks/PlaytesterBattlefield.svelte';
	import PlaytesterZonesSidebar from '#lib/features/decks/PlaytesterZonesSidebar.svelte';
	import PlaytesterInspector from '#lib/features/decks/PlaytesterInspector.svelte';
	import PlaytesterHand from '#lib/features/decks/PlaytesterHand.svelte';
	import {
		playtesterHasPlayableCards,
		playtesterMoveSelectAction
	} from '#lib/features/decks/playtester-board.ts';

	const language = useLanguage();

	let {
		deck,
		cards,
		documents
	}: {
		deck: Deck;
		cards: readonly DeckCard[];
		documents: Record<string, CardDocument>;
	} = $props();

	const deckInput = $derived({ cards, documents, format: deck.format });
	let game = $state<PlaytestState | null>(null);
	let showHelper = $state(true);
	let inspectedZone = $state<'library' | 'graveyard' | 'exile' | null>(null);
	let libraryFilter = $state('');
	let statusMessage = $state('');

	onMount(() => {
		game = createPlaytestState(deckInput);
	});

	const hasPlayableCards = $derived(playtesterHasPlayableCards(cards));

	function dispatch(action: PlaytestAction, announcement?: string) {
		if (!game) return;
		game = playtestReducer(game, action, deckInput);
		if (announcement) statusMessage = announcement;
	}

	function drawOne() {
		if (!game) return;
		const top = game.zones.library[0];
		if (!top) return;
		dispatch({ type: 'draw', count: 1 }, language.t('playtest.status.drew', { name: top.name }));
	}

	function millOne() {
		if (!game) return;
		const top = game.zones.library[0];
		if (!top) return;
		dispatch({ type: 'moveCard', instanceId: top.instanceId, from: 'library', to: 'graveyard' });
	}

	function doMulligan() {
		if (!game) return;
		const nextCount = game.mulliganCount + 1;
		dispatch({ type: 'mulligan' }, language.t('playtest.status.mulliganed', { count: nextCount }));
	}

	function handleMoveSelect(card: PlaytestCard, from: PlaytestZone, event: Event) {
		const select = event.currentTarget as HTMLSelectElement;
		const value = select.value;
		select.value = '';
		const action = playtesterMoveSelectAction(card.instanceId, from, value);
		if (action) dispatch(action);
	}

	function phaseLabel(phase: PlaytestPhase): string {
		return translate(language.locale, `playtest.phase.${phase}` as MessageKey);
	}

	function zoneLabel(zone: PlaytestZone): string {
		return translate(language.locale, `playtest.zone.${zone}` as MessageKey);
	}

	function toggleInspect(zone: 'library' | 'graveyard' | 'exile') {
		if (inspectedZone === zone) {
			inspectedZone = null;
			libraryFilter = '';
		} else {
			inspectedZone = zone;
			libraryFilter = '';
		}
	}

	function closeInspector() {
		inspectedZone = null;
		libraryFilter = '';
	}

	function resetGame() {
		inspectedZone = null;
		dispatch({ type: 'reset' }, language.t('playtest.status.reset'));
	}
</script>

<div class="playtest-page workspace-container">
	<header class="playtest-header">
		<div class="header-title">
			<div class="title-row">
				<h1>{deck.name}</h1>
				<span class="format-badge">{deck.format}</span>
				<span class="ephemeral-badge">{language.t('playtest.ephemeralNotice')}</span>
			</div>
		</div>
		<div class="header-actions">
			<Button
				variant={showHelper ? 'default' : 'secondary'}
				size="sm"
				aria-pressed={showHelper}
				onclick={() => (showHelper = !showHelper)}
			>
				{showHelper ? language.t('playtest.hideHelper') : language.t('playtest.showHelper')}
			</Button>
			<Button href={`/mtg/decks?deck=${deck.id}`} variant="secondary" size="sm">
				{language.t('ui.Back.to.deck')}
			</Button>
		</div>
	</header>

	<p class="sr-only" aria-live="polite">{statusMessage}</p>

	{#if !hasPlayableCards}
		<section class="empty-state">
			<p>{language.t('playtest.deckEmpty')}</p>
			<Button href={`/mtg/decks?deck=${deck.id}`} variant="secondary">
				{language.t('ui.Back.to.deck')}
			</Button>
		</section>
	{:else if !game}
		<section class="empty-state" aria-busy="true">
			<p>{language.t('playtest.loading')}</p>
		</section>
	{:else}
		<PlaytesterControlStrip
			{game}
			{dispatch}
			onDrawOne={drawOne}
			onMulligan={doMulligan}
			onReset={resetGame}
		/>

		<PlaytesterPhaseBar {game} {dispatch} {phaseLabel} />

		{#if game.pendingMulliganBottom > 0}
			<div class="mulligan-banner" role="status">
				<p>
					{language.t(
						pluralKey(language.locale, game.pendingMulliganBottom) === 'one'
							? 'playtest.mulliganBanner.one'
							: 'playtest.mulliganBanner.other',
						{
							mulligans: game.mulliganCount,
							count: game.pendingMulliganBottom
						}
					)}
				</p>
			</div>
		{/if}

		{#if showHelper}
			<PlaytesterHelper
				hand={game.zones.hand}
				mulliganCount={game.mulliganCount}
				{cards}
				{documents}
			/>
		{/if}

		<div class="playmat-layout">
			<PlaytesterBattlefield {game} {dispatch} {zoneLabel} onMoveSelect={handleMoveSelect} />

			<PlaytesterZonesSidebar
				{game}
				{dispatch}
				{inspectedZone}
				{zoneLabel}
				onDrawOne={drawOne}
				onMillOne={millOne}
				onToggleInspect={toggleInspect}
				onMoveSelect={handleMoveSelect}
			/>
		</div>

		<PlaytesterInspector
			{game}
			{inspectedZone}
			bind:libraryFilter
			{dispatch}
			{zoneLabel}
			onMoveSelect={handleMoveSelect}
			onClose={closeInspector}
		/>

		<PlaytesterHand {game} {dispatch} {zoneLabel} onMoveSelect={handleMoveSelect} />
	{/if}
</div>

<style>
	.playtest-page {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		padding-block: 1.25rem 2.5rem;
	}
	.playtest-header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.625rem;
	}
	h1 {
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: var(--text-page-title--line-height);
		font-weight: 400;
		margin: 0;
	}
	.format-badge,
	.ephemeral-badge {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		padding: 0.2rem 0.55rem;
		border-radius: 999px;
		border: 1px solid var(--color-border);
		background: var(--color-surface);
		color: var(--color-text-secondary);
	}
	.header-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.empty-state {
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		padding: 2rem;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 1rem;
	}
	.mulligan-banner {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.75rem 1rem;
		border-radius: 0.75rem;
		border: 1px solid var(--color-warning);
		background: var(--color-surface);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.mulligan-banner p {
		margin: 0;
	}
	.playmat-layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 16.5rem;
		gap: 1rem;
		align-items: start;
	}
	@media (max-width: 960px) {
		.playmat-layout {
			grid-template-columns: 1fr;
		}
	}
</style>
