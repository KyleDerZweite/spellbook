import type { DeckAvailability, DeckCard, DeckSnapshot } from '@spellbook/contracts/decks.ts';
import type { CardDocument } from '#lib/search/types.ts';
import type { DeckEditor } from '#lib/decks/save-lifecycle.ts';
import type { ImportPreview } from '#lib/types/import-preview.ts';

export interface DeckActionFormData {
	success?: boolean;
	message?: string;
	conflict?: { description: string; descriptionRevision: string };
	createDraft?: {
		name?: string;
		format?: string;
		description?: string;
		assembled?: boolean;
	};
	detailsDraft?: {
		deckId: string;
		name: string;
		format: string;
		description: string;
		descriptionRevision: string;
		nameBase?: string;
		formatBase?: string;
		descriptionBase?: string;
	};
	importDraft?: { text?: string; requestId?: string };
	importText?: string;
	preview?: ImportPreview;
	savedDetails?: unknown;
	acknowledgement?: {
		requestId: string;
		deckId: string;
		revision: string;
		changes: {
			entryId: string;
			quantity: number;
			delta: number;
			catalogCardId: string;
			role: string;
		}[];
		removedEntryIds: string[];
	};
}

export const DECK_FORMATS = [
	'Commander',
	'Standard',
	'Modern',
	'Pioneer',
	'Legacy',
	'Vintage',
	'Pauper',
	'Brawl',
	'Casual'
] as const;

export const DECK_FORMAT_OPTIONS = DECK_FORMATS.map((value) => ({ value, label: value }));

export function nativeEditorForFlow(flow: string): DeckEditor | undefined {
	return flow === 'create'
		? 'create'
		: flow === 'edit'
			? 'details'
			: flow === 'import'
				? 'import'
				: flow === 'delete'
					? 'delete'
					: undefined;
}

export function summarizeDeckCards(
	cards: readonly DeckCard[],
	availability: DeckSnapshot['availability']
): { total: number; missing: number } {
	return {
		total: cards.reduce((sum, card) => sum + card.quantity, 0),
		missing: Object.values(availability).reduce((sum, entry) => sum + entry.missing, 0)
	};
}

export function visibleDeckCards(
	cards: readonly DeckCard[],
	input: {
		listQuery: string;
		sortBy: string;
		missingOnly: boolean;
		availability: DeckSnapshot['availability'];
		analysisUnavailable: boolean;
	}
): DeckCard[] {
	const needle = input.listQuery.toLowerCase();
	return cards
		.filter(
			(card) =>
				card.name.toLowerCase().includes(needle) &&
				(input.analysisUnavailable ||
					!input.missingOnly ||
					(input.availability[card.id]?.missing ?? 0) > 0)
		)
		.toSorted((a, b) =>
			input.sortBy === 'quantity'
				? b.quantity - a.quantity || a.name.localeCompare(b.name)
				: a.name.localeCompare(b.name)
		);
}

export function canonicalOwnershipMap(
	saved: Record<string, number>,
	search: Record<string, number>
): Map<string, number> {
	return new Map(Object.entries({ ...saved, ...search }));
}

export function filteredCatalogCards(
	results: readonly CardDocument[],
	ownedByCanonical: ReadonlyMap<string, number>,
	ownedOnly: boolean
): CardDocument[] {
	return results.filter((card) => !ownedOnly || (ownedByCanonical.get(card.oracle_id) ?? 0) > 0);
}

export function importableCardCount(preview: ImportPreview | undefined): number {
	return (
		preview?.resolved
			.filter(({ line }) => line.role !== 'maybeboard')
			.reduce((sum, { line }) => sum + line.quantity, 0) ?? 0
	);
}

export function deckLibraryItemTileHref(url: URL, id: string): string {
	const next = new URL(url.href);
	next.searchParams.set('deck', id);
	next.searchParams.delete('flow');
	return next.pathname + next.search;
}

export function deckLibraryPageHref(url: URL, offset: number): string {
	const next = new URL(url.href);
	next.searchParams.set('dirPage', String(Math.floor(offset / 200) + 1));
	return next.pathname + next.search;
}

export function deckDisplayedView(mounted: boolean, view: 'list' | 'stacks'): 'list' | 'stacks' {
	return mounted ? view : 'list';
}

export function deckAvailabilityMissing(availability: DeckAvailability | undefined): number {
	return availability?.missing ?? 0;
}
