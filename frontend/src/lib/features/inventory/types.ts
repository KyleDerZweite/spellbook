import type { SubmitFunction } from '$app/forms';
import type { Component } from 'svelte';
import type { BrowsePagination } from '#lib/browsing/pagination.ts';
import type { createLanguage } from '#lib/i18n/context.ts';

export type InventoryLanguage = ReturnType<typeof createLanguage>;

/** Game-agnostic inventory entry with opaque game-specific metadata. */
export interface InventoryItem<TMeta = unknown> {
	id: string;
	name: string;
	imageUri: string;
	quantity: number;
	notes: string;
	notesRevision: string;
	createdAt: Date;
	updatedAt: Date;
	gameMeta: TMeta;
}

export interface InventoryGroup {
	id: string;
	name: string;
	entryCount: number;
	quantity: number;
}

export interface InventoryTotals {
	entryCount: number;
	copyCount: number;
	canonicalCardCount: number;
	foilEntryCount: number;
	setCount: number;
}

export interface InventoryQueryBase {
	view: 'cards' | 'groups';
	group: string | null;
	offset: number;
	limit: number;
}

export interface InventoryFilterState {
	search: string;
}

export interface InventoryPage<
	TItem extends InventoryItem<TMeta>,
	TMeta,
	TQuery extends InventoryQueryBase,
	TFacets
> {
	kind: 'Page';
	query: TQuery;
	queryKey: string;
	revision: string;
	entries: TItem[];
	memberships: Array<{ entryId: string; groupId: string }>;
	groups: InventoryGroup[];
	groupPage: InventoryGroup[];
	groupCount: number;
	matching: { entryCount: number; copyCount: number };
	totals: InventoryTotals;
	facets: TFacets;
	viewedAt: string;
}

export interface InventoryRevisionChanged {
	kind: 'RevisionChanged';
	revision: string;
}

export interface InventoryLocation {
	kind: 'Location';
	revision: string;
	index: number | null;
}

export interface InventoryDetailResponse<TItem> {
	status: number;
	ok: boolean;
	json: () => Promise<{ entry: TItem }>;
}

export interface InventoryFilterCodec<
	TFilters extends InventoryFilterState,
	TQuery extends InventoryQueryBase
> {
	fromQuery(query: TQuery): TFilters;
	fromUrl(params: URLSearchParams): TFilters;
	toQuery(filters: TFilters, baseQuery: TQuery, browse: BrowsePagination): TQuery;
	clearFilters(filters: TFilters): TFilters;
	hasFilters(filters: TFilters): boolean;
	hasGameFilters(filters: TFilters): boolean;
	queryHref(
		query: TQuery,
		browse: BrowsePagination,
		canonicalUrl: URL,
		pageNumber?: number,
		routePath?: string
	): string;
	searchText(query: TQuery): string;
	metadataHref?(
		filters: TFilters,
		baseQuery: TQuery,
		browse: BrowsePagination,
		canonicalUrl: URL,
		kind: string,
		value: string
	): string;
}

export interface InventoryRouteData {
	pagination: BrowsePagination;
	window: unknown;
	groups: unknown[];
	memberships: unknown[];
	groupsView: boolean;
	selectedGroupId: string | null;
	viewedAt: Date;
	requestId: string;
	[key: string]: unknown;
}

export interface InventoryNotesRecovery {
	entryId: string;
	notes: string;
	notesRevision: string;
	quantity: number;
	requestId: string;
	quantityBase: number;
	notesOriginal: string;
}

export interface InventoryRouteForm {
	message?: string;
	notesRecovery?: InventoryNotesRecovery;
	latestNotes?: { entryId: string; notes: string; notesRevision: string };
	success?: boolean;
	[key: string]: unknown;
}

export interface InventoryAdapterRuntime {
	account(): string | undefined;
	publication(): boolean;
	expireSavedState(): void;
	onGroupNotFound(): Promise<void> | void;
	language: InventoryLanguage;
}

export interface InventoryWriteAttempt {
	current(): boolean;
	complete(): void;
}

export interface InventoryEntrySubmitHost<TItem extends InventoryItem<TMeta>, TMeta> {
	readonly pendingId: string | null;
	readonly language: InventoryLanguage;
	account(): string | undefined;
	listCards(): TItem[];
	item(id: string): TItem | undefined;
	isHydrated(): boolean;
	inspectionEntryId(): string | null;
	inspectionMode(): 'details' | 'edit' | 'add' | null;
	inspectionToken(): unknown;
	beginWrite(): InventoryWriteAttempt | null;
	confirmWrite(): void;
	applyConfirmedBases(
		formData: FormData,
		acknowledgement: {
			changes: Array<{ entryId: string; quantity: number; notesRevision: string }>;
		}
	): void;
	notesState(): { notesOriginal: string; notesBase: string; quantityBase: number };
	setNotesState(value: { notesOriginal: string; notesBase: string; quantityBase: number }): void;
	draftState(): { id: string | undefined; notes: string; quantity: number };
	setDraftDirty(value: boolean): void;
	setNotesConflict(value: { notes: string; notesRevision: string } | null): void;
	refreshInventory(account: string): Promise<void>;
	refreshTargets(): Promise<void>;
	restoreAnchor(id: string): Promise<boolean>;
	setRemoveId(id: string | null): void;
	setPendingId(id: string | null): void;
	setStatus(value: string): void;
	setMutationError(value: string): void;
	finishRemoval(removedId: string, neighborId: string | null): Promise<void>;
	onEntrySaved(entry: TItem | null): void;
}

export interface InventoryGroupMutationContext {
	account(): string;
	refresh(): Promise<void>;
	onSuccess(): void;
	language: InventoryLanguage;
}

export interface InventoryGroupMutationHandle {
	pending: boolean;
	error: string;
	readonly submit: SubmitFunction;
}

export interface InventoryDataAdapter<
	TItem extends InventoryItem<TMeta>,
	TMeta,
	TQuery extends InventoryQueryBase,
	TFacets
> {
	readonly readOnly: boolean;
	readonly routePath: string;
	toPage(page: unknown): InventoryPage<TItem, TMeta, TQuery, TFacets>;
	toItem(entry: unknown): TItem;
	fetchPage(
		query: TQuery,
		revision: string | undefined,
		signal: AbortSignal,
		runtime: InventoryAdapterRuntime
	): Promise<InventoryPage<TItem, TMeta, TQuery, TFacets> | InventoryRevisionChanged>;
	fetchLocation(
		query: TQuery,
		entryId: string,
		revision: string,
		signal: AbortSignal,
		runtime: InventoryAdapterRuntime
	): Promise<InventoryLocation | InventoryRevisionChanged>;
	fetchEntry(id: string): Promise<InventoryDetailResponse<TItem>>;
	actionHref(actionName: string, current: { search: string }): string;
	invalidateSource(): Promise<void>;
	createEntrySubmit(host: InventoryEntrySubmitHost<TItem, TMeta>): SubmitFunction;
	createGroupMutation(context: InventoryGroupMutationContext): InventoryGroupMutationHandle;
	clearPendingRequests(): void;
}

export interface InventoryGameComponents<
	TItem extends InventoryItem<TMeta>,
	TMeta,
	TQuery extends InventoryQueryBase,
	TFilters extends InventoryFilterState,
	TFacets
> {
	FilterControls: Component<{
		filters: TFilters;
		facets: TFacets;
		open: boolean;
		field: string;
		onFieldChange: (field: string) => void;
		onClosed: () => void;
		getReturnTarget: () => HTMLElement | null;
		setReturnTarget: (target: HTMLElement | null) => void;
	}>;
	ActiveFilters: Component<{
		filters: TFilters;
		facets: TFacets;
		onEdit: (field: string, event: MouseEvent) => void;
	}>;
	SortControl: Component<{ filters: TFilters }>;
	Columns: Component<{ filters: TFilters }>;
	NativeFilters: Component<{
		query: TQuery;
		facets: TFacets;
		filters: TFilters;
	}>;
	Metadata: Component<{
		item: TItem;
		kind: 'set' | 'finish' | 'condition';
		value: string;
		href: string;
		onFilter: (event: MouseEvent, kind: 'set' | 'finish' | 'condition', value: string) => void;
	}>;
	RowBadges: Component<{ item: TItem; asOf: Date }>;
	SetProgress: Component<{
		filters: TFilters;
		facets: TFacets;
	}>;
	NotesRecovery: Component<{
		notesRecovery: InventoryNotesRecovery;
		latestNotes?: { entryId: string; notes: string; notesRevision: string };
		message?: string;
		requestId: string;
	}>;
	Detail: Component<any>;
	ImportDialog: Component<any>;
	GroupEditor: Component<any>;
	EntryGroups: Component<any>;
	RemovalDescription: (item: TItem) => string;
}

export interface InventoryGameModule<
	TItem extends InventoryItem<TMeta>,
	TMeta,
	TQuery extends InventoryQueryBase,
	TFilters extends InventoryFilterState,
	TFacets
> {
	readonly id: string;
	readonly adapter: InventoryDataAdapter<TItem, TMeta, TQuery, TFacets>;
	readonly filters: InventoryFilterCodec<TFilters, TQuery>;
	readonly components: InventoryGameComponents<TItem, TMeta, TQuery, TFilters, TFacets>;
	readonly routes: { searchHref: string; exportHref: string };
	readonly labels: {
		inspect(item: TItem): string;
		actions(item: TItem): string;
		metadata(item: TItem): { setCode: string; finish: string; condition: string };
		isNew(item: TItem, asOf: Date): boolean;
	};
	openSearch(event: MouseEvent): void;
}
