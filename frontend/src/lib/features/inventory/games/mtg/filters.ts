import type { InventoryQuery } from '@spellbook/contracts/inventory.ts';
import { browsePaginationHref, type BrowsePagination } from '#lib/browsing/pagination.ts';
import { inventoryMetadataHref } from '#lib/inventory/filter-shortcuts.ts';
import { inventoryUrl } from '#lib/inventory/window.ts';
import type { InventoryFilterCodec } from '../../types.ts';
import type { MtgFilters } from './model.ts';
import type { InventoryOrder } from '#lib/mtg/inventory-view.ts';

export const MTG_INVENTORY_ROUTE = '/mtg/inventory';

export function mtgOrderFromParams(params: URLSearchParams): InventoryOrder {
	const sort = params.get('sort');
	const variant = params.get('variant');
	return {
		base: sort === 'set' || sort === 'newest' ? sort : 'name',
		direction: params.get('dir') === 'desc' ? 'desc' : 'asc',
		variant:
			variant === 'finish' || variant === 'condition' || variant === 'quantity'
				? {
						column: variant,
						direction: params.get('variantDir') === 'desc' ? 'desc' : 'asc'
					}
				: null
	};
}

export function mtgFiltersFromQuery(query: InventoryQuery): MtgFilters {
	return {
		search: query.q,
		sets: [...query.sets],
		colors: [...(query.colors ?? [])],
		rarities: [...(query.rarities ?? [])],
		types: [...(query.types ?? [])],
		finish: query.finish,
		condition: query.condition,
		order: {
			base: query.sort,
			direction: query.dir,
			variant: query.variant ? { column: query.variant, direction: query.variantDir } : null
		}
	};
}

export function mtgFiltersFromUrl(params: URLSearchParams): MtgFilters {
	return {
		search: params.get('q') ?? '',
		sets: [...new Set(params.getAll('set').map((value) => value.toLowerCase()))].sort(),
		colors: params.getAll('color').map((value) => value.toUpperCase()),
		rarities: params.getAll('rarity').map((value) => value.toLowerCase()),
		types: params.getAll('type'),
		finish: (params.get('finish') ?? 'all') as MtgFilters['finish'],
		condition: (params.get('condition') ?? 'all') as MtgFilters['condition'],
		order: mtgOrderFromParams(params)
	};
}

export function mtgQueryFromFilters(
	filters: MtgFilters,
	baseQuery: InventoryQuery,
	browse: BrowsePagination
): InventoryQuery {
	return {
		...baseQuery,
		q: filters.search.trim(),
		sets: filters.sets,
		colors: filters.colors,
		rarities: filters.rarities,
		types: filters.types,
		finish: filters.finish,
		condition: filters.condition,
		sort: filters.order.base,
		dir: filters.order.direction,
		variant: filters.order.variant?.column ?? null,
		variantDir: filters.order.variant?.direction ?? 'asc',
		offset: 0,
		limit: browse.limit
	};
}

export function mtgQueryHref(
	query: InventoryQuery,
	browse: BrowsePagination,
	canonicalUrl: URL,
	pageNumber = 1,
	routePath = MTG_INVENTORY_ROUTE
): string {
	const url = new URL(routePath, canonicalUrl.href);
	url.search = inventoryUrl(query).toString();
	return browsePaginationHref(url, browse, { page: pageNumber });
}

export function mtgMetadataHref(
	filters: MtgFilters,
	baseQuery: InventoryQuery,
	browse: BrowsePagination,
	canonicalUrl: URL,
	kind: string,
	value: string
): string {
	const queryHref = mtgQueryHref(
		mtgQueryFromFilters(filters, baseQuery, browse),
		browse,
		canonicalUrl,
		1
	);
	return inventoryMetadataHref(new URL(queryHref, canonicalUrl.href), kind as never, value);
}

export const mtgFilterCodec: InventoryFilterCodec<MtgFilters, InventoryQuery> = {
	fromQuery: mtgFiltersFromQuery,
	fromUrl: mtgFiltersFromUrl,
	toQuery: mtgQueryFromFilters,
	clearFilters: (filters) => ({
		...filters,
		search: '',
		sets: [],
		colors: [],
		rarities: [],
		types: [],
		finish: 'all',
		condition: 'all'
	}),
	hasFilters: (filters) =>
		filters.search.trim() !== '' ||
		filters.sets.length > 0 ||
		filters.colors.length > 0 ||
		filters.rarities.length > 0 ||
		filters.types.length > 0 ||
		filters.finish !== 'all' ||
		filters.condition !== 'all',
	hasGameFilters: (filters) =>
		filters.sets.length > 0 ||
		filters.colors.length > 0 ||
		filters.rarities.length > 0 ||
		filters.types.length > 0 ||
		filters.finish !== 'all' ||
		filters.condition !== 'all',
	queryHref: mtgQueryHref,
	searchText: (query) => query.q,
	metadataHref: mtgMetadataHref
};
