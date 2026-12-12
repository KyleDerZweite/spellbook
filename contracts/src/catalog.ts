/** A printing returned by the catalog API. */
export interface CardDocument {
	id: string;
	game?: Game;
	oracle_id: string;
	name: string;
	printed_name?: string;
	normalized_name?: string;
	lang: string;
	released_at: string;
	layout: string;
	mana_cost: string;
	cmc: number;
	type_line: string;
	oracle_text: string;
	colors: string[];
	color_identity: string[];
	keywords: string[];
	card_types: string[];
	power?: string;
	toughness?: string;
	rarity: string;
	set_code: string;
	set_name: string;
	collector_number: string;
	image_uri: string;
	image_uri_small: string;
	is_foil_available: boolean;
	is_nonfoil_available: boolean;
	legalities: Record<string, string>;
	back_face_name?: string;
	back_face_image_uri?: string;
}

/** Catalog search results, with an optional publication identity for pagination. */
export interface SearchResult {
	hits: CardDocument[];
	query: string;
	processingTimeMs: number;
	estimatedTotalHits: number;
	/** Exact matching Printing count; canonical pagination still uses estimatedTotalHits. */
	matchedPrintingTotal: number;
	generationId?: string | null;
	facets?: FacetResponse;
}

export type Game = 'mtg' | 'pokemon' | 'yugioh' | 'digimon';

/** MTG color identifiers. */
export type ManaColor = 'W' | 'U' | 'B' | 'R' | 'G' | 'C';

/** MTG rarity values. */
export type Rarity = 'common' | 'uncommon' | 'rare' | 'mythic';

/** MTG card types. */
export type CardType =
	| 'Creature'
	| 'Instant'
	| 'Sorcery'
	| 'Enchantment'
	| 'Artifact'
	| 'Planeswalker'
	| 'Land'
	| 'Battle'
	| 'Kindred';

/** Central MTG format list shared across Catalog search and Reference decks. */
export const MTG_FORMATS = [
	'standard',
	'pioneer',
	'modern',
	'legacy',
	'vintage',
	'commander',
	'pauper',
	'brawl'
] as const;

/** MTG format identifiers for legality filtering and Reference decks. */
export type LegalityFormat = (typeof MTG_FORMATS)[number];

/** Canonical card counts for each filter value. */
export interface FacetResponse {
	colors: Record<string, number>;
	rarity: Record<string, number>;
	set_code: Record<string, number>;
}

export interface ColorMatch {
	field: 'color' | 'identity';
	any: ManaColor[];
	all: ManaColor[];
	not?: ManaColor[];
}

export const CATALOG_LANGUAGES = [
	'de',
	'en',
	'es',
	'fr',
	'it',
	'pt',
	'ja',
	'ko',
	'ru',
	'zhs',
	'zht',
	'he',
	'la',
	'grc',
	'ar',
	'sa',
	'ph',
	'qya',
	'dw',
	'tlh'
] as const;
export type CatalogLanguage = (typeof CATALOG_LANGUAGES)[number];

export interface CatalogFilters {
	languages?: CatalogLanguage[];
	colorMatch?: ColorMatch;
	colors?: ManaColor[];
	colorIdentity?: ManaColor[];
	rarities?: Rarity[];
	types?: CardType[];
	legalities?: LegalityFormat[];
	sets?: string[];
}

export interface CatalogSearchRequest {
	query: string;
	filters?: CatalogFilters;
	limit?: number;
	offset?: number;
	sort?: 'name:asc' | 'name:desc';
	facets?: boolean;
}

export interface CatalogSearchInput {
	query: string;
	filters: CatalogFilters;
	limit: number;
	offset: number;
	sort?: 'name:asc' | 'name:desc';
	facets: boolean;
}
export interface CatalogCandidateInput {
	normalizedName: string;
	name: string;
	setCode: string | null;
	collectorNumber: string | null;
}
export interface CatalogApplication {
	searchCatalog(query: string, limit?: number, offset?: number): Promise<SearchResult>;
	getCatalogSetNames(setCodes: readonly string[]): Promise<Record<string, string>>;
	getCatalogPrinting(id: string): Promise<CardDocument>;
	resolveCatalogCandidates(line: CatalogCandidateInput): Promise<CardDocument[]>;
	searchCatalogRequest(input: CatalogSearchInput): Promise<SearchResult>;
	getPrintings(oracleId: string, limit?: number, offset?: number): Promise<SearchResult>;
}
