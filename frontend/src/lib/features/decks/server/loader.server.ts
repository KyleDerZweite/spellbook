import { translate } from '#lib/i18n/messages.ts';
import {
	deckLibraryQueryFromParams,
	deckLibraryQueryKey
} from '@spellbook/contracts/deck-library.ts';
import type {
	DeckLibraryPage,
	DeckLibraryQuery
} from '@spellbook/contracts/deck-library.ts';
import type { DeckSnapshot } from '@spellbook/contracts/decks.ts';
import type { DeckDiscoveryResponse } from '@spellbook/contracts/reference-decks.ts';
import { parseLazyBrowsePagination } from '#lib/browsing/pagination.ts';
import {
	DISCOVERY_PAGE_SIZE,
	discoveryQueryFromState,
	discoveryStateFromParams
} from '#lib/decks/discovery-query.ts';
import { error, isHttpError, redirect } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import { application } from '#lib/server/composition.ts';
import { getPrintings } from '#lib/server/catalog/search.ts';
import { DeckNotFoundError } from '#lib/server/data/decks.ts';
import { getDeckLegality } from '#lib/server/mtg/deck-builder.ts';
import { ValidationError } from '@spellbook/contracts/validation.ts';
import type { CardDocument } from '#lib/search/types.ts';
import type { LegalityWarning } from '@spellbook/contracts/legality.ts';

type LoadEvent = Pick<RequestEvent, 'locals' | 'url'>;

type User = NonNullable<LoadEvent['locals']['user']>;

const FLOWS = ['create', 'edit', 'import', 'delete', 'search'] as const;

function isUnauthenticated(cause: unknown): boolean {
	return (
		!!cause &&
		typeof cause === 'object' &&
		'kind' in cause &&
		cause.kind === 'Unauthenticated'
	);
}

function rethrowClientError(cause: unknown): void {
	if (
		isUnauthenticated(cause) ||
		(isHttpError(cause) && cause.status >= 400 && cause.status < 500 && cause.status !== 409)
	)
		throw cause;
}

function emptySnapshot(): DeckSnapshot {
	return {
		relatedTokens: {
			status: 'unavailable',
			items: [],
			unresolved: [],
			unavailableEntryIds: []
		},
		decks: [],
		deckCards: [],
		deckTotals: {},
		deckCovers: {},
		availability: {},
		valueEstimates: null,
		valuationError: null,
		ownedByCanonical: {},
		ownedPrintings: []
	};
}

function initialLibraryPage(
	query: DeckLibraryQuery,
	offset: number
): DeckLibraryPage {
	return {
		query,
		queryKey: deckLibraryQueryKey(query),
		revision: '0',
		offset,
		limit: 200,
		matchingTotal: 0,
		globalTotal: 0,
		items: []
	};
}

async function loadDiscovery(
	user: User,
	state: ReturnType<typeof discoveryStateFromParams>
): Promise<{ discovery: DeckDiscoveryResponse | null; discoveryReadError: string }> {
	try {
		const page = await application.decks.discoverReferenceDecks(
			user,
			discoveryQueryFromState(state)
		);
		const discovery =
			page.offset >= page.total && page.total > 0
				? await application.decks.discoverReferenceDecks(user, {
						...discoveryQueryFromState(state),
						offset:
							Math.max(0, Math.ceil(page.total / DISCOVERY_PAGE_SIZE) - 1) *
							DISCOVERY_PAGE_SIZE
					})
				: page;
		return { discovery, discoveryReadError: '' };
	} catch (cause) {
		rethrowClientError(cause);
		if (cause instanceof ValidationError) throw error(400, cause.message);
		return {
			discovery: null,
			discoveryReadError: 'Reference deck discovery is unavailable. Reload to try again.'
		};
	}
}

async function loadDeckLibrary(
	user: User,
	query: DeckLibraryQuery,
	offset: number,
	selectedDeckId: string | null
): Promise<{ deckLibrary: DeckLibraryPage; deckLibraryReadError: string }> {
	const fallback = initialLibraryPage(query, offset);
	try {
		let page: DeckLibraryPage | undefined;
		for (let attempt = 0; attempt < 2; attempt++) {
			try {
				const loaded = await application.decks.getDeckLibrary(user, {
					...query,
					offset,
					limit: 200
				});
				page =
					loaded.offset >= loaded.matchingTotal && loaded.offset > 0
						? await application.decks.getDeckLibrary(user, {
								...query,
								offset: Math.max(0, Math.ceil(loaded.matchingTotal / 200) - 1) * 200,
								limit: 200
							})
						: loaded;
				break;
			} catch (cause) {
				if (
					attempt === 0 &&
					!!cause &&
					typeof cause === 'object' &&
					'kind' in cause &&
					cause.kind === 'RevisionChanged'
				)
					continue;
				throw cause;
			}
		}
		return { deckLibrary: page ?? fallback, deckLibraryReadError: '' };
	} catch (cause) {
		rethrowClientError(cause);
		if (cause instanceof ValidationError) throw error(400, cause.message);
		const changed =
			!!cause && typeof cause === 'object' && 'kind' in cause && cause.kind === 'RevisionChanged';
		const deckLibraryReadError = changed
			? 'Deck Library changed while loading. Reload to continue.'
			: 'Deck Library is unavailable. Reload to try again.';
		if (!selectedDeckId) throw error(changed ? 409 : 503, deckLibraryReadError);
		return { deckLibrary: fallback, deckLibraryReadError };
	}
}

async function loadSnapshot(
	user: User,
	selectedDeckId: string | null,
	demoSession: string | null,
	locale: LoadEvent['locals']['locale']
): Promise<DeckSnapshot> {
	const snapshot = emptySnapshot();
	if (!selectedDeckId) return snapshot;
	try {
		return await application.decks.getDeck(user, selectedDeckId);
	} catch (cause) {
		if (!(cause instanceof DeckNotFoundError)) throw cause;
		if (!demoSession) throw error(404, translate(locale, 'notice.Deck.not.found'));
		return snapshot;
	}
}

async function loadCatalog(
	user: User,
	query: string,
	oracleId: string,
	snapshot: DeckSnapshot
): Promise<{ catalogCards: CardDocument[]; catalogError: string }> {
	let catalogCards: CardDocument[] = [];
	let catalogError = '';
	if (!query && !oracleId) return { catalogCards, catalogError };
	try {
		if (oracleId && !/^[0-9a-f-]{36}$/i.test(oracleId)) {
			catalogError = 'Select a card to view its printings.';
			return { catalogCards, catalogError };
		}
		const result = oracleId
			? await getPrintings(oracleId)
			: await application.decks.search(user, query);
		catalogCards = result.hits;
		if ('ownedByCanonical' in result) {
			Object.assign(snapshot.ownedByCanonical, result.ownedByCanonical);
		}
		if (oracleId && catalogCards.length) {
			const owned = await application.decks.ownership(user, [catalogCards[0].oracle_id]);
			snapshot.ownedPrintings.push(
				...owned.filter(
					(card) =>
						!snapshot.ownedPrintings.some(
							(existing) => existing.catalogCardId === card.catalogCardId
						)
				)
			);
			for (const card of owned)
				snapshot.ownedByCanonical[card.canonicalCardId] = owned
					.filter((entry) => entry.canonicalCardId === card.canonicalCardId)
					.reduce((sum, entry) => sum + entry.quantity, 0);
		}
	} catch {
		catalogError = 'The card catalog is unavailable. You can still edit your deck.';
	}
	return { catalogCards, catalogError };
}

async function loadLegality(
	user: User,
	deckId: string
): Promise<{
	warnings: LegalityWarning[];
	legalityError: string;
	deckDocuments: Record<string, CardDocument>;
}> {
	const warnings: LegalityWarning[] = [];
	const deckDocuments = new Map<string, CardDocument>();
	let legalityError = '';
	try {
		const legality = await getDeckLegality(user, deckId);
		warnings.push(...legality.warnings);
		for (const [id, document] of Object.entries(legality.deckDocuments))
			deckDocuments.set(id, document);
	} catch {
		legalityError = 'Card legality could not be checked. Try again when the catalog is available.';
	}
	return { warnings, legalityError, deckDocuments: Object.fromEntries(deckDocuments) };
}

export async function loadDeckPage(event: LoadEvent) {
	const { locals, url } = event;
	if (!locals.user) throw redirect(303, '/auth/login?returnTo=/mtg/decks');
	const user = locals.user;
	const { demoSession } = locals;
	const selectedDeckId = url.searchParams.get('deck') ?? null;
	const tab: 'library' | 'discovery' =
		!selectedDeckId && url.searchParams.get('tab') === 'discovery' ? 'discovery' : 'library';
	const discoveryState = discoveryStateFromParams(url.searchParams);
	let directoryQuery: DeckLibraryQuery;
	try {
		directoryQuery = deckLibraryQueryFromParams(url.searchParams);
	} catch {
		throw error(400, 'Invalid Deck Library query');
	}
	const directoryPagination = parseLazyBrowsePagination(
		new URLSearchParams({ page: url.searchParams.get('dirPage') ?? '1' }),
		1_000_000
	);
	let deckLibrary = initialLibraryPage(directoryQuery, directoryPagination.offset);
	let deckLibraryReadError = '';
	let discovery: DeckDiscoveryResponse | null = null;
	let discoveryReadError = '';
	if (tab === 'discovery') {
		({ discovery, discoveryReadError } = await loadDiscovery(user, discoveryState));
	} else {
		({ deckLibrary, deckLibraryReadError } = await loadDeckLibrary(
			user,
			directoryQuery,
			directoryPagination.offset,
			selectedDeckId
		));
	}
	const snapshot = await loadSnapshot(user, selectedDeckId, demoSession, locals.locale);
	const selectedDeck = snapshot.decks.find((deck) => deck.id === selectedDeckId);
	if (selectedDeckId && !selectedDeck && !demoSession)
		throw error(404, translate(locals.locale, 'notice.Deck.not.found'));
	const query = (url.searchParams.get('q') ?? '').trim().slice(0, 200);
	const oracleId = url.searchParams.get('printing') ?? '';
	const [catalog, legality] = await Promise.all([
		loadCatalog(user, query, oracleId, snapshot),
		selectedDeck
			? loadLegality(user, selectedDeck.id)
			: Promise.resolve({
					warnings: [] as LegalityWarning[],
					legalityError: '',
					deckDocuments: {} as Record<string, CardDocument>
				})
	]);
	const requestedFlow = url.searchParams.get('flow') ?? '';
	return {
		...snapshot,
		tab,
		discovery,
		discoveryState,
		discoveryReadError,
		deckLibrary,
		deckLibraryReadError,
		flow: (FLOWS as readonly string[]).includes(requestedFlow) ? requestedFlow : '',
		requestId: crypto.randomUUID(),
		selectedDeckId,
		query,
		oracleId,
		catalogCards: catalog.catalogCards,
		catalogError: catalog.catalogError,
		warnings: legality.warnings,
		legalityError: legality.legalityError,
		deckDocuments: legality.deckDocuments
	};
}
