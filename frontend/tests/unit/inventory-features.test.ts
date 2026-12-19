import { describe, expect, it, vi } from 'vitest';
import type { InventoryQuery } from '@spellbook/contracts/inventory.ts';
import { createLanguage } from '#lib/i18n/context.ts';
import { parseLazyBrowsePagination } from '#lib/browsing/pagination.ts';
import { InventoryController } from '#lib/features/inventory/controller.svelte.ts';
import type {
	InventoryDataAdapter,
	InventoryFilterCodec,
	InventoryFilterState,
	InventoryGameModule,
	InventoryItem,
	InventoryLanguage,
	InventoryQueryBase
} from '#lib/features/inventory/types.ts';
import {
	mtgFilterCodec,
	mtgFiltersFromQuery,
	mtgFiltersFromUrl,
	mtgQueryFromFilters
} from '#lib/features/inventory/games/mtg/filters.ts';
import {
	mtgFinishLabel,
	mtgMetadataLabel,
	mtgSetName
} from '#lib/features/inventory/games/mtg/format.ts';
import {
	mtgItem,
	mtgPage,
	type RawMtgEntry,
	type RawMtgPage
} from '#lib/features/inventory/games/mtg/model.ts';
import { createMtgLiveAdapter } from '#lib/features/inventory/games/mtg/live-adapter.ts';

vi.mock('$app/state', () => ({
	page: {
		data: { user: { accountId: 'owner' } },
		url: new URL('https://spellbook.test/mtg/inventory'),
		shallow: null,
		state: {}
	}
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('#lib/saved-state/workspace.svelte.ts', () => ({
	workspaceSavedState: {
		isActive: () => true,
		subscribe: () => ({
			dispose() {},
			publication: () => () => true,
			invalidate() {},
			beginWrite: () => ({ current: () => true, complete() {} })
		}),
		getState: () => 'active',
		expire() {}
	}
}));

const english = createLanguage(() => 'en');
const german = createLanguage(() => 'de');
const language = english as unknown as InventoryLanguage;

describe('generic inventory controller', () => {
	it('keeps selection, grouping and mutation bases independent of the game module', () => {
		interface Meta {
			code: string;
		}
		type Item = InventoryItem<Meta>;
		interface Filters extends InventoryFilterState {
			onlyActive: boolean;
			order: 'asc' | 'desc';
		}
		const item: Item = {
			id: 'entry-1',
			name: 'First card',
			imageUri: '',
			quantity: 3,
			notes: 'notes',
			notesRevision: '2',
			createdAt: new Date('2026-10-31T12:00:00Z'),
			updatedAt: new Date('2026-10-31T12:00:00Z'),
			gameMeta: { code: 'x' }
		};
		const query: InventoryQueryBase = { view: 'cards', group: null, offset: 0, limit: 200 };
		const page = {
			kind: 'Page' as const,
			query,
			queryKey: 'key',
			revision: '1',
			entries: [item],
			memberships: [{ entryId: 'entry-1', groupId: 'group-1' }],
			groups: [{ id: 'group-1', name: 'Box', entryCount: 1, quantity: 3 }],
			groupPage: [],
			groupCount: 1,
			matching: { entryCount: 1, copyCount: 3 },
			totals: {
				entryCount: 1,
				copyCount: 3,
				canonicalCardCount: 1,
				foilEntryCount: 0,
				setCount: 1
			},
			facets: {},
			viewedAt: '2026-10-31T12:00:00Z'
		};
		const adapter: InventoryDataAdapter<Item, Meta, InventoryQueryBase, Record<string, never>> = {
			readOnly: false,
			routePath: '/game/inventory',
			toPage: (value) => value as typeof page,
			toItem: (entry) => entry as Item,
			fetchPage: async () => page,
			fetchLocation: async () => ({ kind: 'Location', revision: '1', index: 0 }),
			fetchEntry: async () => ({ status: 404, ok: false, json: async () => ({ entry: item }) }),
			actionHref: (name, current) => `/game/inventory?${current.search}&/${name}`,
			invalidateSource: async () => {},
			createEntrySubmit: () => () => {},
			createGroupMutation: () => ({ pending: false, error: '', submit: () => {} }),
			clearPendingRequests: () => {}
		};
		const codec: InventoryFilterCodec<Filters, InventoryQueryBase> = {
			fromQuery: () => ({ search: 'initial', onlyActive: false, order: 'asc' }),
			fromUrl: (params) => ({
				search: params.get('q') ?? '',
				onlyActive: params.get('only') === '1',
				order: params.get('order') === 'desc' ? 'desc' : 'asc'
			}),
			toQuery: (filters, base, browse) => ({ ...base, offset: 0, limit: browse.limit }),
			clearFilters: (filters) => ({ ...filters, search: '', onlyActive: false }),
			hasFilters: (filters) => filters.search !== '' || filters.onlyActive,
			hasGameFilters: (filters) => filters.onlyActive,
			queryHref: (_, browse, canonical, pageNumber = 1, route = '/game/inventory') => {
				const url = new URL(route, canonical.href);
				url.searchParams.set('page', String(pageNumber));
				url.searchParams.set('pageSize', String(browse.pageSize));
				return url.pathname + url.search;
			},
			searchText: () => ''
		};
		const module: InventoryGameModule<
			Item,
			Meta,
			InventoryQueryBase,
			Filters,
			Record<string, never>
		> = {
			id: 'test',
			adapter,
			filters: codec,
			components: {} as never,
			routes: { searchHref: '/game/search', exportHref: '/game/export' },
			labels: {} as never,
			openSearch: () => {}
		};
		const data = {
			pagination: {
				pageSize: 'lazy' as const,
				page: 1,
				limit: 200 as const,
				offset: 0,
				maxOffset: 1000
			},
			window: page,
			groups: page.groups,
			memberships: page.memberships,
			groupsView: false,
			selectedGroupId: null,
			viewedAt: new Date('2026-10-31T12:00:00Z'),
			requestId: 'request-1'
		};
		const controller = new InventoryController<
			Item,
			Meta,
			InventoryQueryBase,
			Filters,
			Record<string, never>
		>({
			data: () => data,
			form: () => null,
			module: () => module,
			language
		});

		expect(controller.filters).toEqual({ search: 'initial', onlyActive: false, order: 'asc' });
		expect(controller.inventoryCards).toEqual([item]);
		expect(controller.groupDirectory).toBe(false);
		expect(controller.actionHref('remove')).toContain('/remove');
		controller.openInspection('entry-1', 'edit', null);
		expect(controller.inspected).toEqual(item);
		expect(controller.notesDraft).toBe('notes');
		expect(controller.entryGroupNames('entry-1')).toBe('Box');
		controller.openRemoval('entry-1');
		controller.cancelRemoval();
		expect(controller.removeId).toBeNull();
		controller.filters = { ...controller.filters, onlyActive: true };
		expect(controller.hasColumnFilters).toBe(true);
		controller.clearFilters();
		expect(controller.filters).toEqual({ search: '', onlyActive: false, order: 'asc' });

		controller.notesOriginal = 'old notes';
		controller.notesBase = '1';
		controller.quantityBase = 3;
		const form = new FormData();
		for (const [key, value] of Object.entries({
			entryId: 'entry-1',
			notes: 'new notes',
			notesOriginal: 'old notes',
			quantity: '5',
			quantityBase: '3'
		}))
			form.set(key, value);
		controller.applyConfirmedBases(form, {
			changes: [{ entryId: 'entry-1', quantity: 5, notesRevision: '4' }]
		});
		expect(controller.notesState()).toEqual({
			notesOriginal: 'new notes',
			notesBase: '4',
			quantityBase: 5
		});
		controller.onEntrySaved({ ...item, notes: 'server', notesRevision: '9', quantity: 7 });
		expect(controller.notesDraft).toBe('server');
		expect(controller.notesBase).toBe('9');
		expect(controller.draftDirty).toBe(false);
	});
});

describe('MTG inventory module adapter and filter contract', () => {
	it('serializes filters through URLs and maps live adapter entries into opaque metadata', async () => {
		const baseQuery: InventoryQuery = {
			q: '',
			sets: [],
			colors: [],
			rarities: [],
			types: [],
			finish: 'all',
			condition: 'all',
			sort: 'name',
			dir: 'asc',
			variant: null,
			variantDir: 'asc',
			view: 'cards',
			group: null,
			offset: 0,
			limit: 200
		};
		const filters = mtgFiltersFromUrl(
			new URLSearchParams(
				'q=%20Elves%20&set=DOM&set=lea&finish=foil&condition=LP&sort=set&dir=desc&variant=quantity&variantDir=desc'
			)
		);
		expect(filters).toEqual({
			search: ' Elves ',
			sets: ['dom', 'lea'],
			colors: [],
			rarities: [],
			types: [],
			finish: 'foil',
			condition: 'LP',
			order: {
				base: 'set',
				direction: 'desc',
				variant: { column: 'quantity', direction: 'desc' }
			}
		});
		const browse = parseLazyBrowsePagination(new URLSearchParams('page=3&pageSize=lazy'));
		const serialized = mtgQueryFromFilters(filters, baseQuery, browse);
		expect(serialized).toMatchObject({
			q: 'Elves',
			sets: ['dom', 'lea'],
			finish: 'foil',
			condition: 'LP',
			sort: 'set',
			dir: 'desc',
			variant: 'quantity',
			variantDir: 'desc',
			offset: 0,
			limit: 200
		});
		const canonical = new URL('https://spellbook.test/mtg/inventory?pageSize=lazy&page=3');
		const href = mtgFilterCodec.queryHref(serialized, browse, canonical);
		expect(href).toContain('page=1');
		expect(href).toContain('set=dom');
		expect(mtgFilterCodec.hasFilters(filters)).toBe(true);
		expect(mtgFilterCodec.clearFilters(filters)).toMatchObject({
			search: '',
			sets: [],
			colors: [],
			rarities: [],
			types: [],
			finish: 'all',
			condition: 'all'
		});

		const rawEntry: RawMtgEntry = {
			id: 'entry-1',
			accountId: 'owner',
			inventoryId: 'inventory',
			game: 'mtg',
			catalogCardId: 'printing',
			canonicalCardId: 'canonical',
			name: 'Llanowar Elves',
			setCode: 'dom',
			imageUri: '',
			quantity: 4,
			finish: 'foil',
			condition: 'NM',
			notes: 'Main deck',
			notesRevision: '3',
			spellbookPosition: 0,
			createdAt: '2026-10-31T12:00:00Z',
			updatedAt: '2026-11-01T13:00:00Z'
		};
		const rawPage: RawMtgPage = {
			kind: 'Page',
			query: baseQuery,
			queryKey: 'key',
			revision: '7',
			entries: [rawEntry],
			memberships: [{ entryId: 'entry-1', groupId: 'group-1' }],
			groups: [{ id: 'group-1', name: 'Binder', entryCount: 1, quantity: 4 }],
			groupPage: [],
			groupCount: 1,
			matching: { entryCount: 1, copyCount: 4 },
			totals: {
				entryCount: 1,
				copyCount: 4,
				canonicalCardCount: 1,
				foilEntryCount: 1,
				setCount: 1
			},
			sets: [{ code: 'dom', name: 'Dominaria' }],
			setProgress: { setCode: 'dom', ownedCanonicalCount: 1, catalogCanonicalCount: 10 },
			viewedAt: '2026-10-31T12:00:00Z'
		};
		const adapter = createMtgLiveAdapter();
		const page = mtgPage(rawPage);
		expect(adapter.toPage(rawPage).entries[0].gameMeta).toMatchObject({
			catalogCardId: 'printing',
			setCode: 'dom',
			finish: 'foil',
			condition: 'NM'
		});
		expect(page.facets.sets).toEqual([{ code: 'dom', name: 'Dominaria' }]);
		expect(adapter.toItem(rawEntry).createdAt).toEqual(new Date(rawEntry.createdAt));
		expect(adapter.toItem(rawEntry).gameMeta).toEqual(mtgItem(rawEntry).gameMeta);
		const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
			expect(String(input)).toContain('/api/v1/mtg/inventory?');
			expect(String(input)).toContain('q=Elves');
			expect(String(input)).toContain('finish=foil');
			expect(String(input)).toContain('revision=7');
			return new Response(JSON.stringify(rawPage), { status: 200 });
		});
		vi.stubGlobal('fetch', fetchMock);
		const fetched = await adapter.fetchPage(serialized, '7', new AbortController().signal, {
			account: () => 'owner',
			publication: () => true,
			expireSavedState: () => {},
			onGroupNotFound: () => {},
			language
		});
		expect(fetchMock).toHaveBeenCalledOnce();
		expect(fetched.kind).toBe('Page');
		vi.unstubAllGlobals();

		expect(mtgFiltersFromQuery(serialized).search).toBe('Elves');
		expect(mtgFinishLabel(english, 'foil')).toBe('Foil');
		expect(mtgFinishLabel(german, 'nonfoil')).toBe('Nicht-Foil');
		expect(mtgMetadataLabel(english, 'set', 'dom')).toBe('DOM');
		expect(mtgSetName([{ code: 'dom', name: 'Dominaria' }], 'DOM')).toBe('Dominaria');
	});
});
