import type { InventoryQuery } from '@spellbook/contracts/inventory.ts';
import type { InventoryGroup, InventoryItem, InventoryPage, InventoryTotals } from '../../types.ts';
import type { InventoryOrder } from '#lib/mtg/inventory-view.ts';

export interface MtgMeta {
	accountId: string;
	inventoryId: string;
	game: string;
	catalogCardId: string;
	canonicalCardId: string;
	setCode: string;
	finish: string;
	condition: string;
	spellbookPosition: number;
}

export interface MtgItem extends InventoryItem<MtgMeta> {}

export interface MtgSetProgress {
	setCode: string;
	ownedCanonicalCount: number;
	catalogCanonicalCount: number;
}

export interface MtgFacets {
	sets: Array<{ code: string; name: string }>;
	setProgress: MtgSetProgress | null;
}

export interface MtgFilters {
	search: string;
	sets: string[];
	colors: string[];
	rarities: string[];
	types: string[];
	finish: InventoryQuery['finish'];
	condition: InventoryQuery['condition'];
	order: InventoryOrder;
}

export type MtgPage = InventoryPage<MtgItem, MtgMeta, InventoryQuery, MtgFacets>;

export interface RawMtgEntry {
	id: string;
	accountId: string;
	inventoryId: string;
	game: string;
	catalogCardId: string;
	canonicalCardId: string;
	name: string;
	setCode: string;
	imageUri: string;
	quantity: number;
	finish: string;
	condition: string;
	notes: string;
	notesRevision: string;
	spellbookPosition: number;
	createdAt: string;
	updatedAt: string;
}

export interface RawMtgPage {
	kind: 'Page';
	query: InventoryQuery;
	queryKey: string;
	revision: string;
	entries: RawMtgEntry[];
	memberships: Array<{ entryId: string; groupId: string }>;
	groups: InventoryGroup[];
	groupPage: InventoryGroup[];
	groupCount: number;
	matching: { entryCount: number; copyCount: number };
	totals: InventoryTotals;
	sets: Array<{ code: string; name: string }>;
	setProgress: MtgFacets['setProgress'];
	viewedAt: string;
}

export function mtgItem(entry: RawMtgEntry): MtgItem {
	return {
		id: entry.id,
		name: entry.name,
		imageUri: entry.imageUri,
		quantity: entry.quantity,
		notes: entry.notes,
		notesRevision: entry.notesRevision,
		createdAt: new Date(entry.createdAt),
		updatedAt: new Date(entry.updatedAt),
		gameMeta: {
			accountId: entry.accountId,
			inventoryId: entry.inventoryId,
			game: entry.game,
			catalogCardId: entry.catalogCardId,
			canonicalCardId: entry.canonicalCardId,
			setCode: entry.setCode,
			finish: entry.finish,
			condition: entry.condition,
			spellbookPosition: entry.spellbookPosition
		}
	};
}

export function mtgPage(page: RawMtgPage): MtgPage {
	return {
		kind: 'Page',
		query: page.query,
		queryKey: page.queryKey,
		revision: page.revision,
		entries: page.entries.map(mtgItem),
		memberships: page.memberships,
		groups: page.groups,
		groupPage: page.groupPage,
		groupCount: page.groupCount,
		matching: page.matching,
		totals: page.totals,
		facets: { sets: page.sets, setProgress: page.setProgress },
		viewedAt: page.viewedAt
	};
}
