import type { SubmitFunction } from '$app/forms';
import { goto } from '$app/navigation';
import { page } from '$app/state';
import { tick, untrack } from 'svelte';
import {
	parseLazyBrowsePagination,
	browsePaginationHref,
	clampBrowsePagination,
	type BrowsePagination
} from '#lib/browsing/pagination.ts';
import { restoreInitialBrowsePosition } from '#lib/browsing/viewport.ts';
import { InventoryTargetReads } from '#lib/inventory/targets.ts';
import { workspaceSavedState } from '#lib/saved-state/workspace.svelte.ts';
import type { ResourceSubscription, ReadLease } from '#lib/saved-state/workspace.ts';
import { isPrimaryClick } from '#lib/search/navigation.ts';
import { InventoryWindow } from './window.ts';
import { effectiveInventoryUrl } from './url.ts';
import type {
	InventoryAdapterRuntime,
	InventoryEntrySubmitHost,
	InventoryFilterState,
	InventoryGameModule,
	InventoryGroup,
	InventoryGroupMutationHandle,
	InventoryItem,
	InventoryLanguage,
	InventoryNotesRecovery,
	InventoryPage,
	InventoryQueryBase,
	InventoryRevisionChanged,
	InventoryRouteData,
	InventoryRouteForm,
	InventoryWriteAttempt
} from './types.ts';

export interface InventoryInspection {
	entryId: string;
	mode: 'details' | 'edit' | 'add';
	returnFocus: HTMLElement | null;
}

export interface InventoryControllerInputs<
	TItem extends InventoryItem<TMeta>,
	TMeta,
	TQuery extends InventoryQueryBase,
	TFilters extends InventoryFilterState,
	TFacets
> {
	data: () => InventoryRouteData;
	form: () => InventoryRouteForm | null | undefined;
	module: () => InventoryGameModule<TItem, TMeta, TQuery, TFilters, TFacets>;
	language: InventoryLanguage;
}

export interface InventoryVirtualListHandle {
	anchor(): { id: string | null; index: number; intra: number };
	scrollToIndex(index: number, intra?: number, isCurrent?: () => boolean): Promise<void>;
}

export interface InventoryGroupListHandle {
	scrollToIndex(index: number, intra?: number, isCurrent?: () => boolean): Promise<void>;
}

function submittedDraftMatches(
	submitted: { id: string; notes: string; quantity: number },
	current: { id: string | undefined; notes: string; quantity: number }
) {
	return (
		submitted.id === current.id &&
		submitted.notes === current.notes &&
		submitted.quantity === current.quantity
	);
}

function confirmedBases(
	form: FormData,
	acknowledgement: { changes: Array<{ entryId: string; quantity: number; notesRevision: string }> },
	current: { notesOriginal: string; notesBase: string; quantityBase: number }
) {
	const change = acknowledgement.changes.find(
		(change) => change.entryId === String(form.get('entryId'))
	);
	if (!change) return current;
	const quantityChanged =
		form.has('quantity') &&
		(!form.has('quantityBase') ||
			Number(form.get('quantity')) !== Number(form.get('quantityBase')));
	const notesChanged =
		form.has('notes') &&
		(!form.has('notesOriginal') ||
			String(form.get('notes')) !== String(form.get('notesOriginal')) ||
			form.has('rebaseNotesRevision'));
	const notesSubmitted =
		notesChanged || (form.has('notes') && !quantityChanged && !form.has('delta'));
	return {
		notesOriginal: notesSubmitted ? String(form.get('notes')) : current.notesOriginal,
		notesBase: notesSubmitted ? change.notesRevision : current.notesBase,
		quantityBase: quantityChanged ? change.quantity : current.quantityBase
	};
}

export class InventoryController<
	TItem extends InventoryItem<TMeta>,
	TMeta,
	TQuery extends InventoryQueryBase,
	TFilters extends InventoryFilterState,
	TFacets
> implements InventoryEntrySubmitHost<TItem, TMeta> {
	private inputs: InventoryControllerInputs<TItem, TMeta, TQuery, TFilters, TFacets>;
	filters = $state<TFilters>() as TFilters;
	browse = $state<BrowsePagination>() as BrowsePagination;
	language: InventoryLanguage;
	browseWindow!: InventoryWindow<TItem, TMeta, TQuery, TFacets>;
	resultsHeading = $state<HTMLHeadingElement | null>(null);
	pageController: AbortController | null = null;
	inspection = $state<InventoryInspection | null>(null);
	removeId = $state<string | null>(null);
	assigningEntryId = $state<string | null>(null);
	removeLifetime = 0;
	assigningLifetime = 0;
	pendingId = $state<string | null>(null);
	status = $state('');
	mutationError = $state('');
	viewedAt = $state<Date | null>(null);
	searchInput = $state<HTMLInputElement | null>(null);
	emptyAction = $state<HTMLAnchorElement | null>(null);
	removalReturnTarget = $state<HTMLElement | null>(null);
	rowMenuRefs = $state<Record<string, HTMLButtonElement | null>>({});
	hydrated = $state(false);
	windowVersion = $state(0);
	virtualList = $state<InventoryVirtualListHandle | null>(null);
	groupList = $state<InventoryGroupListHandle | null>(null);
	toolbar = $state<HTMLDivElement | null>(null);
	toolbarHeight = $state(0);
	confirmedInventoryWrite = $state(0);
	privateCleared = $state(false);
	filterOpen = $state(false);
	filterField = $state<string>('set');
	filterReturnTarget = $state<HTMLElement | null>(null);
	groupLink = $state<HTMLAnchorElement | null>(null);
	groupReturnTarget = $state<HTMLElement | null>(null);
	editingGroup = $state<{ group: InventoryGroup | null } | null>(null);
	importingCsv = $state(false);
	deletingGroup = $state<InventoryGroup | null>(null);
	targetEntries = $state<Record<string, TItem>>({});
	notesDraft = $state('');
	notesBase = $state('0');
	notesOriginal = $state('');
	quantityBase = $state(1);
	notesConflict = $state<{ notes: string; notesRevision: string } | null>(null);
	quantityDraft = $state(1);
	draftDirty = $state(false);
	targetGone = $state(false);
	notesRecovery = $derived(
		this.form && 'notesRecovery' in this.form
			? (this.form.notesRecovery as InventoryNotesRecovery | undefined)
			: undefined
	);
	latestNotes = $derived(
		this.form && 'latestNotes' in this.form
			? (this.form.latestNotes as
					{ entryId: string; notes: string; notesRevision: string } | undefined)
			: undefined
	);
	readonly saveEntry: SubmitFunction;
	readonly groupDeletion: InventoryGroupMutationHandle;
	inventorySubscription = $state<ResourceSubscription | undefined>();
	private anchorRestoreActive = false;
	private anchorController: AbortController | null = null;
	private revisionAnchor: { id: string | null; index: number; intra: number } | null = null;
	private refreshController: AbortController | null = null;
	private lastBrowseSearch = '';
	private lastServerWindow: unknown;
	private mappedServerWindow: unknown;
	private mappedServerPage!: InventoryPage<TItem, TMeta, TQuery, TFacets>;
	private windowAccount = '';
	requestedServerQuery: TQuery | null = $state(null);
	private observedRevision = '';
	private targetReads: InventoryTargetReads<TItem>;
	private readonly handleGroupNotFound = async () => {
		await goto(this.viewHref('groups'), { replace: true });
	};

	constructor(inputs: InventoryControllerInputs<TItem, TMeta, TQuery, TFilters, TFacets>) {
		this.inputs = inputs;
		this.language = inputs.language;
		const initialData = untrack(() => this.data);
		const initialPage = untrack(() => this.adapter.toPage(initialData.window));
		this.lastServerWindow = initialData.window;
		this.mappedServerWindow = initialData.window;
		this.mappedServerPage = initialPage;
		this.browse = untrack(() => initialData.pagination);
		this.filters = untrack(() => this.module.filters.fromQuery(initialPage.query));
		this.lastBrowseSearch = untrack(() => this.effectiveUrl().search);
		this.browseWindow = new InventoryWindow<TItem, TMeta, TQuery, TFacets>(
			async (input, revision, signal) => {
				const publication = this.inventorySubscription?.publication() ?? (() => this.hydrated);
				return this.adapter.fetchPage(input, revision, signal, this.adapterRuntime(publication));
			},
			() => this.windowVersion++,
			() => {
				if (!this.anchorRestoreActive) this.revisionAnchor = this.virtualList?.anchor() ?? null;
			},
			() => this.inventorySubscription?.publication() ?? (() => this.hydrated)
		);
		this.targetReads = new InventoryTargetReads<TItem>(
			() => ({
				account: this.account(),
				generation: this.browseWindow.identity,
				active: this.hydrated,
				targets: [
					...(this.inspection
						? [{ id: this.inspection.entryId, role: 'inspector', lifetime: this.inspection }]
						: []),
					...(this.removeId
						? [{ id: this.removeId, role: 'remove', lifetime: this.removeLifetime }]
						: []),
					...(this.assigningEntryId
						? [{ id: this.assigningEntryId, role: 'groups', lifetime: this.assigningLifetime }]
						: [])
				]
			}),
			(id) => this.adapter.fetchEntry(id),
			(id, entry) => {
				if (!entry) {
					if (id === this.inspection?.entryId) this.targetGone = true;
					delete this.targetEntries[id];
					return;
				}
				this.targetEntries[id] = entry;
				if (id === this.inspection?.entryId) {
					this.targetGone = false;
					if (this.notesDraft === this.notesOriginal) {
						this.notesDraft = entry.notes;
						this.notesBase = entry.notesRevision;
						this.notesOriginal = entry.notes;
					}
					if (this.quantityDraft === this.quantityBase) {
						this.quantityBase = entry.quantity;
						this.quantityDraft = entry.quantity;
					}
				}
			},
			() => workspaceSavedState.expire()
		);
		this.saveEntry = this.adapter.createEntrySubmit(this);
		this.groupDeletion = this.adapter.createGroupMutation({
			account: () => this.account() ?? 'session',
			refresh: () => this.refreshInventory(),
			onSuccess: () => (this.deletingGroup = null),
			language: this.language
		});
		this.setupEffects();
	}

	private get inputsData() {
		return this.inputs.data();
	}
	get data() {
		return this.inputsData;
	}
	get form() {
		return this.inputs.form();
	}
	get module() {
		return this.inputs.module();
	}
	get adapter() {
		return this.module.adapter;
	}

	account(): string | undefined {
		return page.data.user?.accountId;
	}

	get serverPage(): InventoryPage<TItem, TMeta, TQuery, TFacets> {
		const raw = this.data.window;
		if (raw === this.mappedServerWindow) return this.mappedServerPage;
		this.mappedServerWindow = raw;
		this.mappedServerPage = this.adapter.toPage(raw);
		return this.mappedServerPage;
	}

	get currentWindow(): InventoryPage<TItem, TMeta, TQuery, TFacets> {
		this.windowVersion;
		return this.browseWindow.current ?? this.serverPage;
	}

	get visitedSpan() {
		this.windowVersion;
		return this.browseWindow.span;
	}

	get loadedEntries(): Array<{ entry: TItem; index: number }> {
		this.windowVersion;
		return this.hydrated
			? this.browseWindow.loaded()
			: this.serverPage.entries.map((entry, index) => ({
					entry,
					index: this.serverPage.query.offset + index
				}));
	}

	get inventoryCards(): TItem[] {
		return this.loadedEntries.map((row) => row.entry);
	}

	get nativeCards(): TItem[] {
		return this.loadedEntries
			.filter(
				({ index }) =>
					index >= this.currentWindow.query.offset &&
					index < this.currentWindow.query.offset + this.currentWindow.query.limit
			)
			.map(({ entry }) => entry);
	}

	get metrics() {
		this.windowVersion;
		return this.browseWindow.metrics();
	}

	get pins(): number[] {
		return [this.inspection?.entryId, this.removeId, this.assigningEntryId, this.pendingId].flatMap(
			(id) => {
				const entry = this.loadedEntries.find((row) => row.entry.id === id);
				return entry ? [entry.index] : [];
			}
		);
	}

	get asOf(): Date {
		return this.viewedAt ?? this.data.viewedAt;
	}

	get groupDirectoryGroups(): InventoryGroup[] {
		if (!this.hydrated) return this.currentWindow.groupPage;
		const text = this.module.filters.searchText(this.currentWindow.query).toLowerCase();
		return this.currentWindow.groups.filter(
			(group) => !text || group.name.toLowerCase().includes(text)
		);
	}

	get groupDirectory(): boolean {
		return this.currentWindow.query.view === 'groups' && !this.currentWindow.query.group;
	}

	get selectedGroup(): InventoryGroup | undefined {
		return this.currentWindow.groups.find((group) => group.id === this.currentWindow.query.group);
	}

	get assigningEntry(): TItem | undefined {
		return (
			this.targetEntries[this.assigningEntryId ?? ''] ??
			this.inventoryCards.find((entry) => entry.id === this.assigningEntryId)
		);
	}

	get inspected(): TItem | undefined {
		return this.targetEntries[this.inspection?.entryId ?? ''];
	}

	get removing(): TItem | undefined {
		return this.targetEntries[this.removeId ?? ''];
	}

	get hasFilters(): boolean {
		return this.module.filters.hasFilters(this.filters);
	}

	get hasColumnFilters(): boolean {
		return this.module.filters.hasGameFilters(this.filters);
	}

	get matchingQuantity(): number {
		return this.currentWindow.matching.copyCount;
	}

	get facetSets(): Array<{ code: string; name: string }> {
		const facets = this.currentWindow.facets as { sets?: Array<{ code: string; name: string }> };
		return facets.sets ?? [];
	}

	private adapterRuntime(publication: () => boolean): InventoryAdapterRuntime {
		return {
			account: () => this.account(),
			publication,
			expireSavedState: () => workspaceSavedState.expire(),
			onGroupNotFound: this.handleGroupNotFound,
			language: this.language
		};
	}

	effectiveUrl() {
		return effectiveInventoryUrl(page, this.adapter.routePath);
	}

	actionHref(name: string): string {
		return this.adapter.actionHref(name, this.effectiveUrl());
	}

	requestQuery(): TQuery {
		return this.module.filters.toQuery(this.filters, this.serverPage.query, this.browse);
	}

	viewHref(view: 'cards' | 'groups'): string {
		const url = new URL(this.effectiveUrl().href);
		url.searchParams.set('view', view);
		url.searchParams.delete('group');
		return browsePaginationHref(url, this.browse, { page: 1 });
	}

	nativeUrl(input: TQuery, pageNumber = 1): string {
		return this.module.filters.queryHref(
			input,
			this.browse,
			new URL(this.effectiveUrl().href),
			pageNumber,
			this.adapter.routePath
		);
	}

	metadataHref(kind: string, value: string): string {
		const codec = this.module.filters;
		if (!codec.metadataHref) return '';
		return codec.metadataHref(
			this.filters,
			this.serverPage.query,
			this.browse,
			new URL(this.effectiveUrl().href),
			kind,
			value
		);
	}

	filterMetadata(event: MouseEvent, kind: string, value: string) {
		if (!isPrimaryClick(event)) return;
		const href = this.metadataHref(kind, value);
		const params = new URL(href, page.url.href).searchParams;
		this.filters = this.module.filters.fromUrl(params);
		const trigger = event.currentTarget;
		void this.navigatePage(href).then(() => {
			if (
				trigger instanceof HTMLElement &&
				!trigger.isConnected &&
				document.activeElement === document.body
			) {
				this.searchInput?.focus({ preventScroll: true });
			}
		});
	}

	async navigatePage(href: string, replace = false) {
		this.pageController?.abort();
		const controller = new AbortController();
		this.pageController = controller;
		const next = parseLazyBrowsePagination(new URL(href, page.url.href).searchParams, 1_000_000);
		const input = { ...this.requestQuery(), offset: next.offset, limit: next.limit } as TQuery;
		this.browse = next;
		this.requestedServerQuery = input;
		this.lastBrowseSearch = new URL(href, page.url.href).search;
		try {
			await goto(href, { replace, reset: false, shallow: true });
			await this.browseWindow.open(this.windowAccount, input, controller.signal, 'lazy');
			if (controller.signal.aborted || this.pageController !== controller) return;
			this.requestedServerQuery = null;
			await tick();
			if (controller.signal.aborted) return;
			await this.restoreNativeOffset(next.offset);
		} catch (cause) {
			if (!controller.signal.aborted)
				this.mutationError =
					cause instanceof Error
						? this.language.message(cause.message)
						: this.language.t('ui.Could.not.load.this.page');
		} finally {
			if (this.pageController === controller) this.pageController = null;
		}
	}

	lazyRange(start: number, end: number, directory = false, reveal = false) {
		if (!directory) this.browseWindow.plan(start, end, reveal);
		if (!this.hydrated || this.pageController || this.anchorRestoreActive) return;
		const anchorIndex = directory
			? start
			: untrack(() => this.virtualList?.anchor().index ?? this.browse.offset);
		const anchorPage = Math.floor(anchorIndex / this.browse.limit) + 1;
		if (anchorPage === this.browse.page) return;
		this.browse = parseLazyBrowsePagination(
			new URLSearchParams({ pageSize: 'lazy', page: String(anchorPage) })
		);
		const href = browsePaginationHref(new URL(this.effectiveUrl().href), this.browse);
		this.lastBrowseSearch = new URL(href, page.url.href).search;
		void goto(href, {
			replace: true,
			reset: false,
			shallow: true
		});
	}

	private setupEffects() {
		$effect(() => {
			if (!this.hydrated) return;
			const initialRaw = this.data.window;
			untrack(() => {
				if (initialRaw === this.lastServerWindow) return;
				const initial = this.adapter.toPage(initialRaw);
				this.lastServerWindow = initialRaw;
				this.mappedServerWindow = initialRaw;
				this.mappedServerPage = initial;
				this.browseWindow.pinServerPage(initial);
				const account = this.account() ?? 'session';
				if (!workspaceSavedState.isActive(account)) return;
				this.privateCleared = false;
				if (
					this.effectiveUrl().search !== page.url.search &&
					this.browseWindow.current &&
					this.windowAccount === account
				) {
					this.inventorySubscription?.invalidate();
					return;
				}
				const samePage =
					this.browseWindow.current?.queryKey === initial.queryKey &&
					this.browseWindow.current?.query.offset === initial.query.offset &&
					this.browseWindow.current?.query.limit === initial.query.limit &&
					this.browseWindow.browseMode === 'lazy';
				if (!samePage) {
					this.browse = this.data.pagination;
					this.filters = this.module.filters.fromQuery(initial.query);
					this.requestedServerQuery = initial.query;
				}
				this.windowAccount = account;
				this.inventorySubscription?.invalidate();
			});
		});

		$effect(() => {
			if (!this.hydrated || this.requestedServerQuery) return;
			const total = this.groupDirectory
				? this.currentWindow.groupCount
				: this.currentWindow.matching.entryCount;
			const clamped = clampBrowsePagination(this.browse, total);
			if (clamped.page !== this.browse.page)
				untrack(() => {
					void this.navigatePage(
						browsePaginationHref(new URL(this.effectiveUrl().href), clamped),
						true
					);
				});
		});

		$effect(() => {
			if (!this.hydrated) return;
			const input = this.requestQuery();
			if (this.requestedServerQuery) {
				if (
					JSON.stringify({ ...this.requestedServerQuery, offset: 0 }) ===
					JSON.stringify({ ...input, offset: 0 })
				)
					return;
				untrack(() => {
					this.requestedServerQuery = null;
					this.inventorySubscription?.invalidate();
				});
			}
			const account = this.account() ?? 'session';
			const same = untrack(
				() =>
					JSON.stringify({ ...input, offset: 0 }) ===
					JSON.stringify({ ...this.currentWindow.query, offset: 0 })
			);
			if (same) return;
			const controller = new AbortController();
			const timer = setTimeout(() => {
				void (async () => {
					try {
						const typing =
							(input as { q?: string }).q !== (this.currentWindow.query as { q?: string }).q;
						await this.browseWindow.open(account, input, controller.signal, 'lazy');
						if (controller.signal.aborted) return;
						this.browse = parseLazyBrowsePagination(
							new URLSearchParams({ pageSize: String(this.browse.pageSize) })
						);
						const href = this.nativeUrl(input);
						this.lastBrowseSearch = new URL(href, page.url.href).search;
						await goto(href, { replace: typing, reset: false, shallow: true });
					} catch (cause) {
						if (!controller.signal.aborted)
							this.mutationError =
								cause instanceof Error
									? this.language.message(cause.message)
									: this.language.t('ui.Could.not.apply.filters');
					}
				})();
			}, 200);
			return () => {
				clearTimeout(timer);
				controller.abort();
			};
		});

		$effect(() => {
			if (!this.hydrated) return;
			const visibleSearch = this.effectiveUrl().search;
			untrack(() => {
				if (visibleSearch === this.lastBrowseSearch) return;
				this.lastBrowseSearch = visibleSearch;
				const params = new URLSearchParams(visibleSearch);
				this.browse = parseLazyBrowsePagination(params, 1_000_000);
				this.filters = this.module.filters.fromUrl(params);
				this.requestedServerQuery = {
					...this.requestQuery(),
					offset: this.browse.offset
				} as TQuery;
				this.inventorySubscription?.invalidate();
			});
		});

		$effect(() => {
			const revision = this.currentWindow.revision;
			if (!this.hydrated || revision === this.observedRevision) return;
			this.observedRevision = revision;
			if (this.anchorRestoreActive) return;
			untrack(() => {
				const anchor = this.anchorRestoreActive
					? null
					: (this.revisionAnchor ?? this.virtualList?.anchor());
				this.revisionAnchor = null;
				if (anchor?.id) void this.restoreAnchor(anchor.id, anchor.intra, anchor.index);
				void this.refreshTargets().catch((cause) => {
					if (workspaceSavedState.isActive(this.windowAccount))
						this.mutationError =
							cause instanceof Error
								? this.language.message(cause.message)
								: this.language.t('ui.Saved.entry.details.are.unavailable');
				});
			});
		});

		$effect(() => {
			if (!this.hydrated) return;
			const targetIds = new Set([
				this.inspection?.entryId,
				this.removeId,
				this.assigningEntryId,
				this.pendingId
			]);
			const retained = new Set([...this.inventoryCards.map((entry) => entry.id), ...targetIds]);
			untrack(() => {
				for (const id of Object.keys(this.rowMenuRefs))
					if (!retained.has(id)) delete this.rowMenuRefs[id];
				this.retainTargetEntries();
			});
		});

		$effect(() => {
			const anchor = this.data.viewedAt.getTime();
			const started = Date.now();
			this.viewedAt = this.data.viewedAt;
			let timer: ReturnType<typeof setTimeout>;
			const schedule = () => {
				const current = anchor + Date.now() - started;
				const utcDay = 24 * 60 * 60 * 1000;
				const untilMidnight = utcDay - (current % utcDay);
				timer = setTimeout(
					() => {
						this.viewedAt = new Date(anchor + Date.now() - started);
						schedule();
					},
					Math.min(60_000, untilMidnight)
				);
			};
			schedule();
			return () => clearTimeout(timer);
		});
	}

	mount(): () => void {
		this.hydrated = true;
		this.windowAccount = this.account() ?? 'session';
		const server = this.serverPage;
		this.browseWindow.pinServerPage(server);
		this.browseWindow.seed(this.windowAccount, server, () => true, false, 'lazy');
		this.inventorySubscription = workspaceSavedState.subscribe({
			topics: ['inventory'],
			refresh: (lease) => this.refreshInventory(this.windowAccount, lease),
			clear: () => {
				this.privateCleared = true;
				this.requestedServerQuery = {
					...this.requestQuery(),
					offset: this.browse.offset
				} as TQuery;
				this.browseWindow.clear();
				this.targetEntries = {};
				this.inspection = null;
				this.removeId = null;
				this.assigningEntryId = null;
				this.pendingId = null;
				this.notesDraft = '';
				this.notesOriginal = '';
				this.notesBase = '0';
				this.quantityBase = 1;
				this.quantityDraft = 1;
				this.adapter.clearPendingRequests();
			}
		});
		return () => {
			this.hydrated = false;
			this.inventorySubscription?.dispose();
			this.refreshController?.abort();
			this.pageController?.abort();
			this.anchorController?.abort();
			this.browseWindow.clear(true);
		};
	}

	private async restoreNativeOffset(
		offset: number,
		leaseCurrent: () => boolean = this.inventorySubscription?.publication() ?? (() => true)
	) {
		const identity = this.browseWindow.identity;
		const account = this.account();
		const isCurrent = () =>
			leaseCurrent() &&
			this.hydrated &&
			this.browseWindow.identity === identity &&
			this.account() === account;
		if (!isCurrent()) return;
		await tick();
		if (!isCurrent()) return;
		if (offset === 0) restoreInitialBrowsePosition(globalThis.window, 0, 0, 0);
		else if (this.groupDirectory) await this.groupList?.scrollToIndex(offset, 0, isCurrent);
		else await this.virtualList?.scrollToIndex(offset, 0, isCurrent);
	}

	async refreshInventory(expectedAccount = this.account() ?? 'session', lease?: ReadLease) {
		if (!lease) {
			await this.adapter.invalidateSource();
			this.inventorySubscription?.invalidate();
			return;
		}
		const queryLifetime = this.effectiveUrl().search;
		const controlQuery = this.requestQuery();
		const currentLease = () =>
			lease.current() &&
			this.hydrated &&
			queryLifetime === this.effectiveUrl().search &&
			JSON.stringify({ ...this.requestedServerQuery, offset: 0 }) ===
				JSON.stringify({ ...controlQuery, offset: 0 });
		if (!currentLease()) return;
		if (!this.hydrated || expectedAccount !== (this.account() ?? 'session')) return;
		const controller = new AbortController();
		this.refreshController = controller;
		const account = expectedAccount;
		const pendingQuery =
			this.requestedServerQuery &&
			JSON.stringify({ ...this.requestedServerQuery, offset: 0 }) ===
				JSON.stringify({ ...controlQuery, offset: 0 })
				? this.requestedServerQuery
				: null;
		const serverQuery = pendingQuery ? { ...pendingQuery, offset: this.browse.offset } : null;
		const anchor = serverQuery ? null : this.virtualList?.anchor();
		this.anchorController?.abort();
		this.anchorController = null;
		this.anchorRestoreActive = true;
		try {
			const matchCurrent = (query: TQuery | undefined) =>
				query &&
				JSON.stringify({ ...query, offset: 0 }) === JSON.stringify({ ...controlQuery, offset: 0 })
					? query
					: undefined;
			const identity = await this.browseWindow.refresh(
				account,
				lease.signal,
				currentLease,
				(serverQuery ?? matchCurrent(this.browseWindow.current?.query) ?? controlQuery) as TQuery,
				'lazy'
			);
			if (
				!currentLease() ||
				!identity ||
				controller.signal.aborted ||
				this.browseWindow.identity !== identity ||
				account !== (this.account() ?? 'session')
			)
				return;
			this.privateCleared = false;
			if (serverQuery && this.requestedServerQuery === pendingQuery)
				this.requestedServerQuery = null;
			await this.refreshTargets(currentLease);
			if (!currentLease()) return;
			if (anchor?.id) await this.restoreAnchor(anchor.id, anchor.intra, anchor.index, currentLease);
			else
				await this.restoreNativeOffset(this.browseWindow.current?.query.offset ?? 0, currentLease);
		} finally {
			if (this.refreshController === controller) {
				this.refreshController = null;
				if (!this.anchorController) this.anchorRestoreActive = false;
			}
		}
	}

	async restoreAnchor(
		id: string,
		intra = 0,
		fallbackIndex = 0,
		leaseCurrent: () => boolean = this.inventorySubscription?.publication() ?? (() => true)
	) {
		if (!leaseCurrent()) return false;
		this.anchorController?.abort();
		const controller = new AbortController();
		this.anchorController = controller;
		this.anchorRestoreActive = true;
		try {
			const location = await this.browseWindow.locateAndLoad(
				id,
				async (query, entryId, revision, signal) => {
					const response = await this.adapter.fetchLocation(
						query,
						entryId,
						revision,
						signal,
						this.adapterRuntime(leaseCurrent)
					);
					return response;
				},
				controller.signal,
				leaseCurrent
			);
			if (
				!leaseCurrent() ||
				!location ||
				controller.signal.aborted ||
				this.browseWindow.identity !== location.identity
			)
				return false;
			const index =
				location.index ??
				Math.min(
					fallbackIndex,
					Math.max(0, (this.browseWindow.current?.matching.entryCount ?? 0) - 1)
				);
			await this.virtualList?.scrollToIndex(
				index,
				location.index === null ? 0 : intra,
				() =>
					leaseCurrent() &&
					!controller.signal.aborted &&
					this.browseWindow.identity === location.identity
			);
			if (
				!leaseCurrent() ||
				controller.signal.aborted ||
				this.browseWindow.identity !== location.identity
			)
				return false;
			const addressed = parseLazyBrowsePagination(
				new URLSearchParams({
					pageSize: String(this.browse.pageSize),
					page: String(Math.floor(index / this.browse.limit) + 1)
				}),
				1_000_000
			);
			if (addressed.page !== this.browse.page) {
				this.browse = addressed;
				const href = browsePaginationHref(new URL(this.effectiveUrl().href), this.browse);
				this.lastBrowseSearch = new URL(href, page.url.href).search;
				await goto(href, { replace: true, reset: false, shallow: true });
			}
			return !controller.signal.aborted && this.browseWindow.identity === location.identity;
		} catch (cause) {
			if (!controller.signal.aborted)
				this.mutationError =
					cause instanceof Error
						? this.language.message(cause.message)
						: this.language.t('ui.Could.not.restore.the.inventory.position');
			return false;
		} finally {
			if (this.anchorController === controller) {
				this.anchorRestoreActive = false;
				this.anchorController = null;
				this.revisionAnchor = null;
			}
		}
	}

	refreshTargets(
		current: () => boolean = this.inventorySubscription?.publication() ?? (() => true)
	) {
		return this.targetReads.refresh(current);
	}

	private retainTargetEntries() {
		const ids = new Set([
			this.inspection?.entryId,
			this.removeId,
			this.assigningEntryId,
			this.pendingId
		]);
		for (const id of Object.keys(this.targetEntries))
			if (!ids.has(id)) delete this.targetEntries[id];
	}

	membershipsFor(entryId: string) {
		return (this.hydrated ? this.browseWindow.memberships() : this.currentWindow.memberships)
			.filter((membership) => membership.entryId === entryId)
			.map((membership) => membership.groupId);
	}

	entryGroupNames(entryId: string) {
		const ids = new Set(this.membershipsFor(entryId));
		return this.currentWindow.groups
			.filter((group) => ids.has(group.id))
			.map((group) => group.name)
			.join(' · ');
	}

	editGroup(group: InventoryGroup | null, trigger: HTMLElement | null) {
		this.groupReturnTarget = trigger;
		this.deletingGroup = null;
		this.editingGroup = { group };
	}

	removeGroup(group: InventoryGroup, trigger: HTMLElement | null) {
		this.groupReturnTarget = trigger;
		this.groupDeletion.error = '';
		this.editingGroup = null;
		this.deletingGroup = group;
	}

	assignGroups(entryId: string) {
		this.groupReturnTarget = this.rowMenuRefs[entryId] ?? this.searchInput;
		this.targetEntries[entryId] = this.inventoryCards.find((e) => e.id === entryId)!;
		this.assigningLifetime++;
		this.assigningEntryId = entryId;
		this.retainTargetEntries();
	}

	returnFromGroup(event: Event) {
		event.preventDefault();
		if (this.groupReturnTarget?.isConnected) this.groupReturnTarget.focus({ preventScroll: true });
		else this.groupLink?.focus({ preventScroll: true });
	}

	openInspection(id: string, mode: 'details' | 'edit' | 'add', returnFocus: HTMLElement | null) {
		const card = this.inventoryCards.find((entry) => entry.id === id);
		if (!card) return;
		this.targetEntries[id] = card;
		this.notesDraft = card.notes;
		this.notesBase = card.notesRevision;
		this.notesOriginal = card.notes;
		this.quantityBase = card.quantity;
		this.notesConflict = null;
		this.quantityDraft = card.quantity;
		this.draftDirty = false;
		this.targetGone = false;
		this.inspection = { entryId: id, mode, returnFocus };
		this.retainTargetEntries();
	}

	openRemoval(id: string) {
		this.mutationError = '';
		this.removalReturnTarget = this.rowMenuRefs[id] ?? this.searchInput;
		this.targetEntries[id] = this.inventoryCards.find((e) => e.id === id)!;
		this.removeLifetime++;
		this.removeId = id;
		this.retainTargetEntries();
	}

	cancelRemoval() {
		this.removeId = null;
		this.mutationError = '';
	}

	returnFromRemoval(event: Event) {
		event.preventDefault();
		if (this.removalReturnTarget?.isConnected)
			this.removalReturnTarget.focus({ preventScroll: true });
		else this.searchInput?.focus({ preventScroll: true });
	}

	revealInventoryFocus(event: FocusEvent) {
		const target = event.target;
		if (
			!this.toolbar ||
			!(target instanceof HTMLElement) ||
			this.toolbar.contains(target) ||
			!(this.toolbar.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING)
		)
			return;
		const overlap =
			this.toolbar.getBoundingClientRect().bottom + 4 - target.getBoundingClientRect().top;
		if (overlap > 0) globalThis.window.scrollBy({ top: -overlap, behavior: 'instant' });
	}

	editFilter(field: string, event: MouseEvent) {
		this.filterField = field;
		this.filterReturnTarget =
			event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
		this.filterOpen = true;
	}

	clearFilters() {
		this.filters = this.module.filters.clearFilters(this.filters);
	}

	// InventoryEntrySubmitHost implementation.
	listCards(): TItem[] {
		return this.inventoryCards;
	}

	item(id: string): TItem | undefined {
		return this.inventoryCards.find((entry) => entry.id === id);
	}

	isHydrated(): boolean {
		return this.hydrated;
	}

	inspectionEntryId(): string | null {
		return this.inspection?.entryId ?? null;
	}

	inspectionMode(): 'details' | 'edit' | 'add' | null {
		return this.inspection?.mode ?? null;
	}

	inspectionToken(): unknown {
		return this.inspection;
	}

	beginWrite(): InventoryWriteAttempt | null {
		return this.inventorySubscription?.beginWrite() ?? null;
	}

	confirmWrite(): void {
		this.confirmedInventoryWrite++;
	}

	applyConfirmedBases(
		formData: FormData,
		acknowledgement: {
			changes: Array<{ entryId: string; quantity: number; notesRevision: string }>;
		}
	): void {
		const bases = confirmedBases(formData, acknowledgement, {
			notesOriginal: this.notesOriginal,
			notesBase: this.notesBase,
			quantityBase: this.quantityBase
		});
		this.notesOriginal = bases.notesOriginal;
		this.notesBase = bases.notesBase;
		this.quantityBase = bases.quantityBase;
	}

	notesState() {
		return {
			notesOriginal: this.notesOriginal,
			notesBase: this.notesBase,
			quantityBase: this.quantityBase
		};
	}

	setNotesState(value: { notesOriginal: string; notesBase: string; quantityBase: number }) {
		this.notesOriginal = value.notesOriginal;
		this.notesBase = value.notesBase;
		this.quantityBase = value.quantityBase;
	}

	draftState() {
		return {
			id: this.inspection?.entryId,
			notes: this.notesDraft,
			quantity: this.quantityDraft
		};
	}

	setDraftDirty(value: boolean) {
		this.draftDirty = value;
	}

	setNotesConflict(value: { notes: string; notesRevision: string } | null) {
		this.notesConflict = value;
	}

	setRemoveId(id: string | null) {
		this.removeId = id;
	}

	setPendingId(id: string | null) {
		this.pendingId = id;
	}

	setStatus(value: string) {
		this.status = value;
	}

	setMutationError(value: string) {
		this.mutationError = value;
	}

	async finishRemoval(removedId: string, neighborId: string | null) {
		await tick();
		this.removalReturnTarget =
			this.rowMenuRefs[neighborId ?? ''] ?? this.searchInput ?? this.emptyAction;
		this.removeId = null;
	}

	onEntrySaved(entry: TItem | null) {
		if (!entry) return;
		this.quantityBase = this.quantityDraft = entry.quantity;
		this.notesOriginal = this.notesDraft = entry.notes;
		this.notesBase = entry.notesRevision;
		this.draftDirty = false;
	}
}
