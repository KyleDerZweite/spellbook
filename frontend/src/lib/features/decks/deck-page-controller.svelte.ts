import { untrack, onDestroy, onMount } from 'svelte';
import { goto, invalidate } from '$app/navigation';
import { page as routePage } from '$app/state';
import type { SubmitFunction } from '$app/forms';
import { useLanguage } from '#lib/i18n/context.ts';
import type { PageProps } from '../../../routes/mtg/decks/$types';
import { deckSections } from '#lib/decks/sections.ts';
import { readSavedJSON } from '#lib/saved-state/read.ts';
import { workspaceSavedState } from '#lib/saved-state/workspace.svelte.ts';
import type { ResourceSubscription } from '#lib/saved-state/workspace.ts';
import { refreshSelectedDeck, SelectedDeckReadError } from '#lib/decks/selected-refresh.ts';
import { SelectedDeckOptionalReads } from '#lib/decks/selected-optional-reads.ts';
import type { CardDocument } from '#lib/search/types.ts';
import {
	DeckSaveLifecycle,
	type DeckEditor,
	type DeckSubmission
} from '#lib/decks/save-lifecycle.ts';
import { DEFAULT_PHASE_RS_URL, getPhaseRsUrl } from '#lib/phase-rs.ts';
import type { DemoDeck } from '#lib/demo/decks.ts';
import { createDeckDataAdapter, type DeckDataAdapter } from './deck-data-adapter.ts';
import {
	DECK_FORMAT_OPTIONS,
	filteredCatalogCards,
	importableCardCount,
	nativeEditorForFlow,
	summarizeDeckCards,
	visibleDeckCards,
	type DeckActionFormData
} from './deck-page-model.ts';
import type { ImportPreview } from '#lib/types/import-preview.ts';

type DeckPageData = PageProps['data'];
type DeckCardEntry = DeckPageData['deckCards'][number];

export class DeckPageController {
	private readonly props: {
		get data(): DeckPageData;
		get form(): DeckActionFormData | null | undefined;
		language: ReturnType<typeof useLanguage>;
	};
	private adapterCache: { data: DeckPageData; adapter: DeckDataAdapter } | null = null;

	get data() {
		return this.props.data;
	}
	get form(): DeckActionFormData | null | undefined {
		return this.props.form as DeckActionFormData | null | undefined;
	}
	get language() {
		return this.props.language;
	}
	get adapter(): DeckDataAdapter {
		const data = this.data;
		if (!this.adapterCache || this.adapterCache.data !== data)
			this.adapterCache = { data, adapter: createDeckDataAdapter(data) };
		return this.adapterCache.adapter;
	}
	get isDemo() {
		return this.adapter.isDemo;
	}
	get canImport() {
		return this.adapter.canImport;
	}

	savedDecks = $state<DeckPageData>(null as unknown as DeckPageData);
	deckSubscription = $state<ResourceSubscription | undefined>();
	deletedTarget = $state(false);
	createOpen = $state(false);
	phaseRsOpen = $state(false);
	phaseRsUrl = $state(DEFAULT_PHASE_RS_URL);
	phaseRsBusy = $state(false);
	phaseRsDckText = $state<string | null>(null);
	private phaseRsLoadToken = 0;
	phaseRsStatusKey = $state<
		'deck.phaseRs.copied' | 'deck.phaseRs.copyFailed' | 'deck.phaseRs.loadFailed' | null
	>(null);
	createTrigger = $state<HTMLElement | null>(null);
	searchTrigger = $state<HTMLElement | null>(null);
	createName = $state('');
	createFormat = $state('Commander');
	createDescription = $state('');
	createAssembled = $state(false);
	nameDraft = $state('');
	formatDraft = $state('');
	editOpen = $state(false);
	descriptionDraft = $state('');
	descriptionBaseRevision = $state('');
	editingDeckId = $state('');
	nameBase = $state('');
	formatBase = $state('');
	descriptionBase = $state('');
	importOpen = $state(false);
	deleteOpen = $state(false);
	pendingExport = $state<{ label: string; href: string } | null>(null);
	missingExportOpen = $state(false);
	missingExportTrigger = $state<HTMLElement | null>(null);
	actionsTrigger = $state<HTMLButtonElement | null>(null);
	busy = $state(false);
	importText = $state('');
	importRequestId = $state('');
	importRequestText = $state('');
	inspectorForm = $state<HTMLFormElement | undefined>();
	private pendingRequests = new Map<string, string>();
	addRole = $state('main');
	addQuantity = $state(1);
	listQuery = $state('');
	ownedOnly = $state(false);
	sortBy = $state('name');
	view = $state<'list' | 'stacks'>('stacks');
	mounted = $state(false);
	missingOnly = $state(false);
	searchOpen = $state(false);
	inspected = $state<CardDocument | null>(null);
	inspectedEntryId = $state<string | null>(null);
	inspectorQuantity = $state(1);
	inspectorRole = $state('main');
	inspectorQuantityBase = $state(1);
	inspectorRoleBase = $state('main');
	query = $state('');
	results = $state<CardDocument[]>([]);
	searchOwned = $state<Record<string, number>>({});
	inspectorOwned = $state<DeckPageData['ownedPrintings']>([]);
	ownershipLoading = $state(false);
	ownershipError = $state('');
	private inspectorOpening = 0;
	searching = $state(false);
	searchError = $state('');
	saveStatus = $state('');
	saveError = $state('');
	removed = $state<DeckCardEntry | null>(null);
	optionalReads: SelectedDeckOptionalReads;
	saveLifecycle: DeckSaveLifecycle;
	private saveAccount = '';

	formats = DECK_FORMAT_OPTIONS;
	get roles() {
		const t = this.language.t;
		return [
			{ value: 'commander', label: 'Commander' },
			{ value: 'main', label: t('ui.Main.deck') },
			{ value: 'sideboard', label: t('ui.Sideboard') },
			{ value: 'companion', label: t('ui.Companion') }
		];
	}
	get displayedView() {
		return this.mounted ? this.view : 'list';
	}
	get selectedDeck() {
		return this.savedDecks.decks.find((deck) => deck.id === this.data.selectedDeckId);
	}
	get detailsDraft() {
		return this.form?.detailsDraft?.deckId === this.selectedDeck?.id
			? this.form?.detailsDraft
			: undefined;
	}
	get deckCards() {
		return this.savedDecks.deckCards.filter((card) => card.deckId === this.data.selectedDeckId);
	}
	get availability() {
		return this.savedDecks.availability;
	}
	get total() {
		return summarizeDeckCards(this.deckCards, this.availability).total;
	}
	get missing() {
		return summarizeDeckCards(this.deckCards, this.availability).missing;
	}
	get ownedByCanonical() {
		return this.adapter.ownedByCanonical(this.savedDecks.ownedByCanonical, this.searchOwned);
	}
	get visibleCards() {
		return visibleDeckCards(this.deckCards, {
			listQuery: this.listQuery,
			sortBy: this.sortBy,
			missingOnly: this.missingOnly,
			availability: this.availability,
			analysisUnavailable: this.data.demoAnalysisUnavailable
		});
	}
	get sections() {
		return deckSections(
			this.deckCards,
			this.visibleCards,
			this.savedDecks.deckDocuments,
			this.language.locale
		);
	}
	get catalogCards() {
		return filteredCatalogCards(this.results, this.ownedByCanonical, this.ownedOnly);
	}
	get preview() {
		return this.form?.preview as ImportPreview | undefined;
	}
	get importableCount() {
		return importableCardCount(this.preview);
	}
	get inspectedEntry() {
		return this.savedDecks.deckCards.find((card) => card.id === this.inspectedEntryId);
	}
	get inspectorGone() {
		return !!this.inspectedEntryId && !this.inspectedEntry;
	}

	constructor(props: DeckPageController['props']) {
		this.props = props;
		const data = props.data;
		const form = untrack(() => props.form);
		const savedDecks = untrack(() => ({
			...data,
			deckLibrary: { ...data.deckLibrary, items: [] }
		}));
		this.savedDecks = savedDecks;
		this.createName = untrack(() => form?.createDraft?.name ?? '');
		this.createFormat = untrack(() => form?.createDraft?.format ?? 'Commander');
		this.createDescription = untrack(() => form?.createDraft?.description ?? '');
		this.createAssembled = untrack(() => form?.createDraft?.assembled ?? false);
		this.nameDraft = untrack(
			() =>
				form?.detailsDraft?.name ??
				savedDecks.decks.find((d) => d.id === data.selectedDeckId)?.name ??
				''
		);
		this.formatDraft = untrack(
			() =>
				form?.detailsDraft?.format ??
				savedDecks.decks.find((d) => d.id === data.selectedDeckId)?.format ??
				''
		);
		this.descriptionDraft = untrack(
			() =>
				form?.detailsDraft?.description ??
				savedDecks.decks.find((d) => d.id === data.selectedDeckId)?.description ??
				''
		);
		this.descriptionBaseRevision = untrack(
			() =>
				form?.detailsDraft?.descriptionRevision ??
				savedDecks.decks.find((d) => d.id === data.selectedDeckId)?.descriptionRevision ??
				''
		);
		this.nameBase = untrack(
			() =>
				form?.detailsDraft?.nameBase ??
				savedDecks.decks.find((d) => d.id === data.selectedDeckId)?.name ??
				''
		);
		this.formatBase = untrack(
			() =>
				form?.detailsDraft?.formatBase ??
				savedDecks.decks.find((d) => d.id === data.selectedDeckId)?.format ??
				''
		);
		this.descriptionBase = untrack(
			() =>
				form?.detailsDraft?.descriptionBase ??
				savedDecks.decks.find((d) => d.id === data.selectedDeckId)?.description ??
				''
		);
		this.importText = untrack(() => form?.importDraft?.text ?? form?.importText ?? '');
		this.importRequestId = untrack(() => form?.importDraft?.requestId ?? '');
		this.importRequestText = untrack(() => this.importText.trim());
		this.query = untrack(() => data.query);
		this.results = untrack(() => data.catalogCards);
		this.saveAccount = untrack(() => data.user?.accountId ?? '');
		this.saveLifecycle = untrack(
			() => new DeckSaveLifecycle(data.user?.accountId ?? '', data.selectedDeckId, data.flow)
		);
		this.optionalReads = new SelectedDeckOptionalReads({
			route: () => ({
				accountId: this.data.user?.accountId ?? '',
				deckId: this.data.selectedDeckId,
				flow: this.data.flow,
				scope: this.data
			}),
			active: (accountId) => workspaceSavedState.isActive(accountId),
			inspector: () =>
				this.inspected
					? { canonicalCardId: this.inspected.oracle_id, opening: this.inspectorOpening }
					: null,
			search: () => ({ query: this.query, open: this.searchOpen }),
			initialSearch: untrack(() => (!data.oracleId && !data.catalogError ? data.query : undefined)),
			publication: () => this.deckSubscription?.publication() ?? (() => false),
			read: readSavedJSON,
			ownership: (value) => {
				this.inspectorOwned = value;
			},
			results: (value) => {
				this.results = value.hits;
				this.searchOwned = value.ownedByCanonical;
			},
			ownershipStatus: (loading, error) => {
				this.ownershipLoading = loading;
				this.ownershipError = error;
			},
			searchStatus: (loading, error) => {
				this.searching = loading;
				this.searchError = error;
			}
		});
		const initialNativeEditor = untrack(() => nativeEditorForFlow(this.data.flow));
		if (initialNativeEditor) this.saveLifecycle.open(initialNativeEditor);
		this.registerLifecycle();
	}

	private registerLifecycle() {
		$effect(() => {
			const next = this.data;
			this.adapter.applyRouteData(
				() => {
					this.savedDecks = next;
				},
				() => untrack(() => this.deckSubscription?.invalidate())
			);
		});
		onMount(() => {
			this.deckSubscription = workspaceSavedState.subscribe({
				topics: ['decks', 'inventory', 'values'],
				clear: () => {
					this.savedDecks = {
						...this.savedDecks,
						decks: [],
						relatedTokens: {
							status: 'unavailable',
							items: [],
							unresolved: [],
							unavailableEntryIds: []
						},
						deckCards: [],
						availability: {},
						valueEstimates: null,
						valuationError: null,
						ownedPrintings: [],
						ownedByCanonical: {},
						deckDocuments: {},
						deckTotals: {},
						deckCovers: {}
					};
					this.nameDraft = '';
					this.descriptionDraft = '';
					this.descriptionBase = '';
					this.formatDraft = '';
					this.importText = '';
					this.createName = '';
					this.createDescription = '';
					this.inspected = null;
					this.removed = null;
					this.results = [];
					this.searchOwned = {};
					this.inspectorOwned = [];
					this.pendingRequests.clear();
					this.optionalReads.clear();
					this.saveLifecycle.destroy();
				},
				refresh: async (lease) => {
					await this.adapter.refresh(async () => {
						const routeData = this.data;
						try {
							await refreshSelectedDeck({
								lease,
								read: readSavedJSON,
								context: () => this.optionalReads.context(),
								state: () => ({
									confirmedDecks: [...this.savedDecks.decks, ...this.data.decks],
									details:
										this.editOpen || this.data.flow === 'edit'
											? {
													name: this.nameDraft,
													nameBase: this.nameBase,
													format: this.formatDraft,
													formatBase: this.formatBase,
													description: this.descriptionDraft,
													descriptionBase: this.descriptionBase,
													descriptionRevision: this.descriptionBaseRevision
												}
											: null,
									inspector: this.inspectedEntryId
										? {
												entryId: this.inspectedEntryId,
												opening: this.inspectorOpening,
												quantity: this.inspectorQuantity,
												quantityBase: this.inspectorQuantityBase,
												role: this.inspectorRole,
												roleBase: this.inspectorRoleBase
											}
										: null
								}),
								publish: (value) => {
									if (value.details?.name !== undefined) this.nameDraft = value.details.name;
									if (value.details?.nameBase !== undefined) this.nameBase = value.details.nameBase;
									if (value.details?.format !== undefined) this.formatDraft = value.details.format;
									if (value.details?.formatBase !== undefined)
										this.formatBase = value.details.formatBase;
									if (value.details?.description !== undefined)
										this.descriptionDraft = value.details.description;
									if (value.details?.descriptionBase !== undefined)
										this.descriptionBase = value.details.descriptionBase;
									if (value.details?.descriptionRevision !== undefined)
										this.descriptionBaseRevision = value.details.descriptionRevision;
									if (value.inspector?.quantity !== undefined)
										this.inspectorQuantity = value.inspector.quantity;
									if (value.inspector?.quantityBase !== undefined)
										this.inspectorQuantityBase = value.inspector.quantityBase;
									if (value.inspector?.role !== undefined)
										this.inspectorRole = value.inspector.role;
									if (value.inspector?.roleBase !== undefined)
										this.inspectorRoleBase = value.inspector.roleBase;
									this.savedDecks = {
										...this.savedDecks,
										...value.snapshot,
										...value.optionalLegality
									};
									if (value.ownership && value.ownershipContext)
										this.optionalReads.acceptOwnership(value.ownership, value.ownershipContext);
									if (value.search && value.searchContext)
										this.optionalReads.acceptSearch(value.search, value.searchContext);
									this.deletedTarget = false;
								}
							});
						} catch (cause) {
							if (
								lease.current() &&
								this.data === routeData &&
								cause instanceof SelectedDeckReadError &&
								cause.deckUnavailable
							) {
								this.deletedTarget = true;
								this.savedDecks = {
									...this.savedDecks,
									valueEstimates: null,
									valuationError: null
								};
							}
							throw cause;
						}
					});
				}
			});
			this.optionalReads.watchSearchActivity(window.matchMedia('(max-width: 1000px)'));
			return () => this.deckSubscription?.dispose();
		});
		$effect(() => {
			this.data.selectedDeckId;
			this.data.flow;
			if (this.deckSubscription) untrack(() => this.deckSubscription?.invalidate());
		});
		$effect(() => {
			if (this.editOpen && this.selectedDeck && this.editingDeckId !== this.selectedDeck.id) {
				this.editingDeckId = this.selectedDeck.id;
				const draft = this.detailsDraft;
				this.nameDraft = draft?.name ?? this.selectedDeck.name;
				this.formatDraft = draft?.format ?? this.selectedDeck.format;
				this.descriptionDraft = draft?.description ?? this.selectedDeck.description;
				this.descriptionBase = draft?.descriptionBase ?? this.selectedDeck.description;
				this.nameBase = draft?.nameBase ?? this.selectedDeck.name;
				this.formatBase = draft?.formatBase ?? this.selectedDeck.format;
				this.descriptionBaseRevision =
					draft?.descriptionRevision ?? this.selectedDeck.descriptionRevision;
			}
			if (!this.editOpen) this.editingDeckId = '';
		});
		onMount(() => {
			this.mounted = true;
		});
		$effect(() => {
			const accountId = this.data.user?.accountId ?? '';
			if (this.saveAccount !== accountId) {
				this.pendingRequests.clear();
				this.importRequestId = '';
				this.saveAccount = accountId;
			}
			if (
				this.saveLifecycle.setScope(
					this.data.user?.accountId ?? '',
					this.data.selectedDeckId,
					this.data.flow
				)
			) {
				this.optionalReads.clear();
				this.savedDecks = { ...this.savedDecks, valueEstimates: null, valuationError: null };
				this.busy = false;
				this.saveError = '';
				this.saveStatus = '';
				this.createOpen = false;
				this.editOpen = false;
				this.importOpen = false;
				this.deleteOpen = false;
				this.missingExportOpen = false;
				this.inspected = null;
				const editor = nativeEditorForFlow(this.data.flow);
				if (editor) this.saveLifecycle.open(editor);
			}
		});
		$effect(() => {
			if (!this.createOpen && this.data.flow !== 'create') this.saveLifecycle.close('create');
			if (!this.editOpen && this.data.flow !== 'edit') this.saveLifecycle.close('details');
			if (!this.importOpen && this.data.flow !== 'import') this.saveLifecycle.close('import');
			if (!this.deleteOpen && this.data.flow !== 'delete') this.saveLifecycle.close('delete');
			if (!this.inspected) this.saveLifecycle.close('inspector');
		});
		onDestroy(() => {
			this.saveLifecycle.destroy();
			this.optionalReads.dispose();
		});
	}

	openEditor = (editor: Exclude<DeckEditor, 'inspector'>) => {
		this.saveLifecycle.open(editor);
		if (editor === 'create') this.createOpen = true;
		if (editor === 'details') this.editOpen = true;
		if (editor === 'import') this.importOpen = true;
		if (editor === 'delete') this.deleteOpen = true;
	};

	loadPhaseRsDck = (deckId: string) => {
		this.phaseRsStatusKey = null;
		this.phaseRsDckText = null;
		this.phaseRsBusy = true;
		const token = ++this.phaseRsLoadToken;
		fetch(`/mtg/decks/${deckId}/export?format=dck`)
			.then((response) => (response.ok ? response.text() : Promise.reject(new Error('export'))))
			.then((text) => {
				if (token !== this.phaseRsLoadToken) return;
				this.phaseRsDckText = text;
			})
			.catch(() => {
				if (token !== this.phaseRsLoadToken) return;
				this.phaseRsDckText = null;
				this.phaseRsStatusKey = 'deck.phaseRs.loadFailed';
			})
			.finally(() => {
				if (token === this.phaseRsLoadToken) this.phaseRsBusy = false;
			});
	};

	openPhaseRsDialog = (deckId: string) => {
		this.phaseRsUrl = getPhaseRsUrl();
		this.phaseRsOpen = true;
		this.loadPhaseRsDck(deckId);
	};

	copyDckAndOpenPhaseRs = async () => {
		this.phaseRsStatusKey = null;
		const targetUrl = getPhaseRsUrl();
		this.phaseRsUrl = targetUrl;
		if (!this.phaseRsDckText || !navigator.clipboard?.writeText) {
			this.phaseRsStatusKey = 'deck.phaseRs.copyFailed';
			return;
		}
		const clipboardPromise = navigator.clipboard.writeText(this.phaseRsDckText);
		window.open(targetUrl, '_blank', 'noopener,noreferrer');
		try {
			await clipboardPromise;
			this.phaseRsStatusKey = 'deck.phaseRs.copied';
		} catch {
			this.phaseRsStatusKey = 'deck.phaseRs.copyFailed';
		}
	};

	exportAction = (label: string, href: string) => {
		if (this.data.demoDeckChanged) return { label, state: 'disabled' as const };
		if (this.savedDecks.warnings.length > 0) {
			return {
				label,
				state: 'warning' as const,
				onSelect: () => {
					this.pendingExport = { label, href };
				}
			};
		}
		return { label, state: 'download' as const, href };
	};

	setSearchQuery = (value: string) => {
		if (this.query === value) return;
		this.query = value;
		this.optionalReads.searchChanged('query');
	};

	setSearchOpen = (value: boolean) => {
		if (this.searchOpen === value) return;
		this.searchOpen = value;
		this.optionalReads.searchChanged();
	};

	closeInspector = () => {
		this.inspectorOpening++;
		this.inspected = null;
		this.optionalReads.closeInspector();
	};

	inspect = async (card: CardDocument, entry?: DeckCardEntry) => {
		this.inspectorOpening++;
		this.saveLifecycle.open('inspector', entry?.id ?? card.id);
		this.inspected = card;
		this.inspectedEntryId = entry?.id ?? null;
		this.inspectorQuantity = entry?.quantity ?? this.addQuantity;
		this.inspectorRole = entry?.role ?? this.addRole;
		this.inspectorQuantityBase = this.inspectorQuantity;
		this.inspectorRoleBase = this.inspectorRole;
		this.inspectorOwned = [];
		const owned = await this.adapter.inspectOwned(card, () => this.optionalReads.readOwnership());
		if (owned) this.inspectorOwned = owned;
	};

	findCards = async (event: SubmitEvent) => {
		event.preventDefault();
		await this.optionalReads.submitSearch();
	};

	directoryParams = () => {
		const params = new URLSearchParams();
		for (const key of ['dirQ', 'dirFormat', 'dirSort', 'dirPage'])
			for (const value of routePage.url.searchParams.getAll(key)) params.append(key, value);
		return params;
	};

	action = (name: string) => {
		const params = this.directoryParams();
		if (this.data.selectedDeckId) params.set('deck', this.data.selectedDeckId);
		if (this.data.query) params.set('q', this.data.query);
		if (this.data.oracleId) params.set('printing', this.data.oracleId);
		if (this.data.flow) params.set('flow', this.data.flow);
		return `?/${name}&${params}`;
	};

	allDecksHref = () => {
		const url = new URL(routePage.url.href);
		for (const key of ['deck', 'flow', 'q', 'printing']) url.searchParams.delete(key);
		return url.pathname + url.search;
	};

	flowHref = (flow = '') => {
		const p = this.directoryParams();
		if (this.data.selectedDeckId) p.set('deck', this.data.selectedDeckId);
		if (this.data.query) p.set('q', this.data.query);
		if (flow) p.set('flow', flow);
		return `/mtg/decks?${p}`;
	};

	openCreate = (event: MouseEvent) => {
		event.preventDefault();
		this.createTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
		this.openEditor('create');
	};

	reportUnconfirmedSave = () => {
		this.saveError = this.language.t(
			'ui.Could.not.confirm.the.save.Your.changes.are.still.here.Try.again'
		);
		this.saveStatus = this.language.t('ui.Could.not.confirm.the.save.Try.again');
	};

	isCurrentSave = (submission: DeckSubmission) => {
		return (
			workspaceSavedState.isActive(this.data.user?.accountId) &&
			this.saveLifecycle.isCurrent(submission) &&
			this.data.user?.accountId === submission.scope.accountId &&
			this.data.selectedDeckId === submission.scope.deckId &&
			this.data.flow === submission.scope.flow
		);
	};

	save: SubmitFunction = ({ formData, formElement, action: target, cancel }) => {
		if (
			this.busy ||
			this.deletedTarget ||
			(this.inspectedEntryId && !this.inspectedEntry && target.searchParams.has('/changePrinting'))
		) {
			cancel();
			return;
		}
		const operation =
			[...target.searchParams.keys()].find((key) => key.startsWith('/'))?.slice(1) ?? '';
		const data = this.data;
		const handled = this.adapter.interceptSave({
			operation,
			formData,
			session: data.demoSession ?? '',
			generation: data.demoWriteGeneration,
			accountId: data.user?.accountId,
			prepareDeck: () => {
				const selectedDeck = this.selectedDeck;
				const deckId =
					operation === 'createDeck'
						? crypto.randomUUID()
						: String(formData.get('deckId') ?? data.selectedDeckId ?? '');
				const seed: DemoDeck | undefined =
					selectedDeck && selectedDeck.id === deckId
						? $state.snapshot({
								deck: selectedDeck,
								cards: this.deckCards,
								documents: this.savedDecks.deckDocuments,
								tokens: this.savedDecks.relatedTokens
							})
						: undefined;
				return { deckId, seed };
			},
			cancel,
			flow: data.flow,
			flowHref: () => this.flowHref(),
			onDemoDisabled: () => {
				this.saveError = this.language.t('demo.disabled');
			},
			onStart: () => {
				this.busy = true;
				this.saveError = '';
				this.saveStatus = '';
			},
			onEnd: () => {
				this.busy = false;
			},
			onError: (messageKey) => {
				this.saveError = this.language.t(messageKey);
			},
			onCreatedOrDeleted: () => {
				this.createOpen = false;
				this.deleteOpen = false;
			},
			onFlowEditClose: () => {
				this.editOpen = false;
			},
			onInspectorClose: () => {
				this.inspected = null;
			}
		});
		if (handled) return;
		return this.saveLive({ formData, formElement, target, operation });
	};

	saveLive = ({
		formData,
		formElement,
		target,
		operation
	}: {
		formData: FormData;
		formElement: HTMLFormElement;
		target: URL;
		operation: string;
	}): ReturnType<SubmitFunction> => {
		const write = this.deckSubscription?.beginWrite(['decks']);
		const submission = this.saveLifecycle.capture(
			operation,
			String(formData.get('entryId') || formData.get('catalogCardId') || ''),
			formElement === this.inspectorForm
		);
		this.busy = true;
		this.saveError = '';
		this.saveStatus = 'Saving…';
		const removedCard = target.searchParams.has('/removeCard')
			? this.deckCards.find((card) => card.id === formData.get('entryId'))
			: undefined;
		if (target.searchParams.has('/commitImport')) {
			const text = String(formData.get('text') ?? '').trim();
			if (!this.importRequestId || this.importRequestText !== text)
				this.importRequestId = crypto.randomUUID();
			this.importRequestText = text;
			formData.set('requestId', this.importRequestId);
		} else {
			const payload =
				target.pathname +
				target.search +
				JSON.stringify([...formData.entries()].filter(([name]) => name !== 'requestId'));
			let requestId = this.pendingRequests.get(payload);
			if (!requestId) {
				requestId = crypto.randomUUID();
				this.pendingRequests.set(payload, requestId);
			}
			formData.set('requestId', requestId);
		}
		const savedRequestId = String(formData.get('requestId') || '');
		const submittedImportText = this.importText;
		const submittedDetails = target.searchParams.has('/updateDeck')
			? {
					name: String(formData.get('name')),
					format: String(formData.get('format')),
					description: String(formData.get('description'))
				}
			: null;
		const submittedInspector = target.searchParams.has('/changePrinting')
			? {
					id: String(formData.get('entryId')),
					quantity: Number(formData.get('quantity')),
					role: String(formData.get('role')),
					printing: String(formData.get('catalogCardId'))
				}
			: null;

		return async ({ result, update }) => {
			try {
				if (!(write?.current() ?? true) || !this.isCurrentSave(submission)) return;
				if (result.type === 'error') {
					this.reportUnconfirmedSave();
					return;
				}
				const savedDetails = result.type === 'success' ? result.data?.savedDetails : undefined;
				if (
					!(await this.saveLifecycle.refresh(submission, () =>
						result.type === 'redirect'
							? update({ reset: false })
							: update({ reset: false, refreshAll: false, navigate: false })
					)) ||
					!this.isCurrentSave(submission)
				)
					return;
				if (
					(result.type === 'success' || result.type === 'failure') &&
					target.searchParams.has('/previewImport') &&
					this.importText === submittedImportText
				) {
					const previewText = result.data?.importDraft?.text;
					if (typeof previewText === 'string' && previewText) {
						this.importText = previewText;
						const file = formElement.querySelector<HTMLInputElement>('input[type=file]');
						if (file) file.value = '';
					}
				}
				if (result.type === 'success' || result.type === 'redirect') {
					this.saveStatus = this.language.t('ui.Saved');
					for (const [payload, id] of this.pendingRequests)
						if (id === savedRequestId) this.pendingRequests.delete(payload);
					if (removedCard) {
						this.removed = removedCard;
						if (this.saveLifecycle.canClose(submission, 'inspector')) this.inspected = null;
					}
					if (
						this.saveLifecycle.canClose(submission, 'inspector') &&
						submittedInspector &&
						this.inspectedEntryId === submittedInspector.id &&
						this.inspectorQuantity === submittedInspector.quantity &&
						this.inspectorRole === submittedInspector.role &&
						this.inspectorForm &&
						new FormData(this.inspectorForm).get('catalogCardId') === submittedInspector.printing
					)
						this.inspected = null;
					const inspectorBase =
						result.type === 'success'
							? this.saveLifecycle.savedInspector(
									submission,
									savedRequestId,
									result.data?.acknowledgement
								)
							: undefined;
					if (
						inspectorBase &&
						submittedInspector &&
						this.inspectedEntryId === submittedInspector.id
					) {
						this.inspectorQuantityBase = inspectorBase.quantity;
						this.inspectorRoleBase = inspectorBase.role;
						if (this.inspectorQuantity === submittedInspector.quantity)
							this.inspectorQuantity = inspectorBase.quantity;
						if (this.inspectorRole === submittedInspector.role)
							this.inspectorRole = inspectorBase.role;
					}
					if (target.searchParams.has('/addCard') && formData.get('undo')) this.removed = null;
					if (this.saveLifecycle.canClose(submission, 'create')) this.createOpen = false;
					const unchangedDetails =
						submittedDetails &&
						this.nameDraft === submittedDetails.name &&
						this.formatDraft === submittedDetails.format &&
						this.descriptionDraft === submittedDetails.description;
					const savedBase = this.saveLifecycle.savedDetails(submission, savedDetails);
					if (savedBase && submittedDetails) {
						this.nameBase = savedBase.name;
						this.formatBase = savedBase.format;
						this.descriptionBase = savedBase.description;
						this.descriptionBaseRevision = savedBase.descriptionRevision;
						if (this.nameDraft === submittedDetails.name) this.nameDraft = savedBase.name;
						if (this.formatDraft === submittedDetails.format) this.formatDraft = savedBase.format;
						if (this.descriptionDraft === submittedDetails.description)
							this.descriptionDraft = savedBase.description;
					}
					if (savedBase && this.saveLifecycle.canClose(submission, 'details') && unchangedDetails)
						this.editOpen = false;
					if (this.saveLifecycle.canClose(submission, 'delete')) this.deleteOpen = false;
					if (
						this.saveLifecycle.canClose(submission, 'import') &&
						this.importText.trim() === this.importRequestText
					) {
						this.importOpen = false;
						this.importText = '';
						this.importRequestId = '';
					}
				}
			} catch {
				if (this.isCurrentSave(submission)) this.reportUnconfirmedSave();
			} finally {
				write?.complete();
				if (!(write?.current() ?? true) || !this.isCurrentSave(submission)) return;
				if (result.type === 'failure')
					this.saveStatus = this.language.t('ui.Could.not.save.Try.again');
				this.busy = false;
			}
		};
	};
}
