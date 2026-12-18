import type { DeckCard } from '@spellbook/contracts/decks.ts';
import type {
	PlaytestAction,
	PlaytestCard,
	PlaytestState,
	PlaytestZone
} from '#lib/decks/playtest.ts';

export function playtesterHasPlayableCards(cards: readonly DeckCard[]): boolean {
	return cards.some(
		(card) => (card.role === 'main' || card.role === 'commander') && card.quantity > 0
	);
}

export function playtesterBattlefieldGroups(zones: PlaytestState['zones']): {
	lands: PlaytestCard[];
	permanents: PlaytestCard[];
} {
	const lands: PlaytestCard[] = [];
	const permanents: PlaytestCard[] = [];
	for (const card of zones.battlefield) {
		if (card.isLand) lands.push(card);
		else permanents.push(card);
	}
	return { lands, permanents };
}

export function playtesterInspectedCards(
	zones: PlaytestState['zones'],
	inspectedZone: 'library' | 'graveyard' | 'exile' | null,
	filter: string
): PlaytestCard[] {
	if (!inspectedZone) return [];
	const list = zones[inspectedZone];
	const needle = filter.trim().toLowerCase();
	if (inspectedZone !== 'library' || !needle) return list;
	return list.filter((card) => card.name.toLowerCase().includes(needle));
}

export function playtesterMoveSelectAction(
	instanceId: string,
	from: PlaytestZone,
	value: string
): PlaytestAction | null {
	if (!value) return null;
	if (value === 'library:top')
		return { type: 'moveCard', instanceId, from, to: 'library', position: 'top' };
	if (value === 'library:bottom')
		return { type: 'moveCard', instanceId, from, to: 'library', position: 'bottom' };
	return { type: 'moveCard', instanceId, from, to: value as PlaytestZone };
}

export function playtesterZoneTop(cards: readonly PlaytestCard[]): PlaytestCard | undefined {
	return cards[cards.length - 1];
}
