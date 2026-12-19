import { describe, expect, it } from 'vitest';
import {
	DISCOVERY_PAGE_SIZE,
	discoveryHref,
	discoveryQueryFromState,
	discoveryStateFromParams,
	hasActiveDiscoveryFilters,
	safeHttpUrl
} from '../../src/lib/decks/discovery-query.ts';
import {
	discoveryFormatLabel,
	discoveryPagination,
	parseDiscoveryBudget,
	parseDiscoveryMinOwnership
} from '../../src/lib/features/decks/superbrew-discovery-model.ts';

describe('SuperBrew deck discovery URL state', () => {
	it('parses defaults when params are empty or invalid', () => {
		const state = discoveryStateFromParams(
			new URLSearchParams({
				discFormat: 'not-a-format',
				discBudget: '-10',
				discMinOwned: '250',
				discMode: 'other',
				discSort: 'unknown',
				discPage: '0'
			})
		);

		expect(state).toEqual({
			format: '',
			colors: [],
			source: '',
			query: '',
			maxMissingCost: null,
			minOwnership: null,
			inventoryMode: 'all',
			sort: 'missing_cost:asc',
			page: 1
		});
		expect(hasActiveDiscoveryFilters(state)).toBe(false);
	});

	it('parses valid budget, ownership, inventoryMode, sort, and pagination params', () => {
		const state = discoveryStateFromParams(
			new URLSearchParams({
				tab: 'discovery',
				discFormat: 'Modern',
				discSource: 'mtggoldfish',
				discQ: '  Boros Energy  ',
				discBudget: '25,50',
				discMinOwned: '75',
				discMode: 'free',
				discSort: 'ownership:desc',
				discPage: '3'
			})
		);

		expect(state).toEqual({
			format: 'modern',
			colors: [],
			source: 'mtggoldfish',
			query: 'Boros Energy',
			maxMissingCost: 25.5,
			minOwnership: 75,
			inventoryMode: 'free',
			sort: 'ownership:desc',
			page: 3
		});
		expect(hasActiveDiscoveryFilters(state)).toBe(true);

		expect(discoveryQueryFromState(state)).toEqual({
			format: 'modern',
			colors: undefined,
			source: 'mtggoldfish',
			query: 'Boros Energy',
			maxMissingCost: 25.5,
			minOwnership: 75,
			inventoryMode: 'free',
			sort: 'ownership:desc',
			limit: DISCOVERY_PAGE_SIZE,
			offset: 2 * DISCOVERY_PAGE_SIZE
		});
		expect(parseDiscoveryBudget(' 25,50 ')).toBe(25.5);
		expect(parseDiscoveryBudget('-1')).toBeNull();
		expect(parseDiscoveryMinOwnership('75')).toBe(75);
		expect(parseDiscoveryMinOwnership('')).toBeNull();
		expect(discoveryFormatLabel('modern')).toBe('Modern');
		expect(discoveryPagination(49, 3)).toEqual({ totalPages: 3, currentPage: 3 });
		expect(discoveryPagination(0, 4)).toEqual({ totalPages: 1, currentPage: 1 });
	});

	it('serializes minimal canonical discovery URLs', () => {
		expect(discoveryHref({})).toBe('/mtg/decks?tab=discovery');
		expect(
			discoveryHref({
				format: 'pauper',
				maxMissingCost: 15,
				minOwnership: 50,
				inventoryMode: 'free',
				sort: 'meta_share:desc',
				page: 2
			})
		).toBe(
			'/mtg/decks?tab=discovery&discFormat=pauper&discBudget=15&discMinOwned=50&discMode=free&discSort=meta_share%3Adesc&discPage=2'
		);
	});

	it('allows only absolute http/https URLs for external reference deck sources', () => {
		expect(safeHttpUrl('https://www.mtggoldfish.com/archetype/modern-boros-energy')).toBe(
			'https://www.mtggoldfish.com/archetype/modern-boros-energy'
		);
		expect(safeHttpUrl('http://example.test/deck')).toBe('http://example.test/deck');
		expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
		expect(safeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
		expect(safeHttpUrl('/relative/path')).toBeNull();
		expect(safeHttpUrl(null)).toBeNull();
	});
});
