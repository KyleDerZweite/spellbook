<script lang="ts">
	import { demoDeckLibrary } from '#lib/demo/decks.ts';
	import { useLanguage } from '#lib/i18n/context.ts';
	import Layers from '@lucide/svelte/icons/layers';
	import { onMount, untrack, tick } from 'svelte';
	import { goto, replaceState } from '$app/navigation';
	import { page as route } from '$app/state';
	import type {
		DeckLibraryPage,
		DeckLibraryItem,
		DeckLibraryLocation
	} from '@spellbook/contracts/deck-library.ts';
	import {
		DeckLibraryWindow,
		deckLibraryParams,
		deckLibraryGeometry,
		deckLibraryMountedRows,
		readDeckLibraryJSON,
		deckLibraryTiles,
		deckLibraryMeasurement,
		DeckLibraryLocateAttempts,
		deckLibraryTilePosition
	} from '#lib/decks/library-window.ts';
	import {
		measureBrowseViewport,
		captureBrowseAnchor,
		browseAnchorScrollTop,
		browseOriginShift,
		restoreInitialBrowsePosition
	} from '#lib/browsing/viewport.ts';
	import { nextLoadedRange } from '#lib/browsing/loadedSpan.ts';
	import { workspaceSavedState } from '#lib/saved-state/workspace.svelte.ts';
	import type { ResourceSubscription } from '#lib/saved-state/workspace.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import SavedStateStatus from '#lib/saved-state/SavedStateStatus.svelte';
	import MissingCardsDialog from '#lib/components/decks/MissingCardsDialog.svelte';
	import { MAX_MISSING_EXPORT_DECKS } from '@spellbook/contracts/decks.ts';
	import DeckLibraryToolbar from '#lib/features/decks/DeckLibraryToolbar.svelte';
	import ActiveFilterChips, {
		type ActiveFilterChip
	} from '#lib/components/ui/ActiveFilterChips.svelte';
	import { filterOptionLabel, MANA_COLORS } from '#lib/search/filter-options.ts';
	import DeckLibrarySelectionBar from '#lib/features/decks/DeckLibrarySelectionBar.svelte';
	import DeckLibraryTile from '#lib/features/decks/DeckLibraryTile.svelte';
	import DeckLibraryPagination from '#lib/features/decks/DeckLibraryPagination.svelte';
	import {
		deckLibraryFilterUrl,
		deckLibraryPageHref,
		deckLibraryTileHref,
		deckLibraryTileMetrics,
		toggleDeckSelection as toggleDeckSelectionEntry
	} from '#lib/features/decks/deck-library-model.ts';

	let {
		page,
		accountId,
		demoSession,
		analysisUnavailable = false
	}: {
		page: DeckLibraryPage;
		accountId: string;
		demoSession?: string | null;
		analysisUnavailable?: boolean;
	} = $props();
	const directoryFormId = $props.id();
	const language = useLanguage();
	let view = $state<'grid' | 'compact'>('grid');
	let filterOpen = $state(false);
	let selectingForExport = $state(false);
	let selectedDeckIds = $state<string[]>([]);
	let missingExportOpen = $state(false);
	let missingExportTrigger = $state<HTMLElement | null>(null);
	const atSelectionLimit = $derived(selectedDeckIds.length >= MAX_MISSING_EXPORT_DECKS);
	function toggleDeckSelection(id: string) {
		selectedDeckIds = toggleDeckSelectionEntry(selectedDeckIds, id, MAX_MISSING_EXPORT_DECKS);
	}
	let selectedFormat = $state(untrack(() => page.query.format));
	let selectedColors = $state<string[]>(untrack(() => [...(page.query.colors ?? [])]));
	let selectedSort = $state(untrack(() => page.query.sort));
	const libraryChips = $derived.by<ActiveFilterChip[]>(() => [
		...(selectedFormat ? [{ key: 'format', label: selectedFormat }] : []),
		...selectedColors.map((code) => {
			const mana = MANA_COLORS.find((color) => color.id === code);
			return {
				key: `color:${code}`,
				label: mana ? filterOptionLabel(mana, language.locale) : code,
				color: code
			};
		})
	]);
	async function submitDirectory() {
		await tick();
		(document.getElementById(directoryFormId) as HTMLFormElement | null)?.requestSubmit();
	}
	async function removeLibraryChip(key: string) {
		if (key === 'format') selectedFormat = '';
		else if (key.startsWith('color:'))
			selectedColors = selectedColors.filter((code) => code !== key.slice(6));
		await submitDirectory();
	}
	async function clearLibraryChips() {
		selectedFormat = '';
		selectedColors = [];
		await submitDirectory();
	}
	async function sortBy(sort: DeckLibraryPage['query']['sort']) {
		selectedSort = sort;
		await tick();
		(document.getElementById(directoryFormId) as HTMLFormElement | null)?.requestSubmit();
	}
	let version = $state(0),
		enhanced = $state(false),
		terminal = $state(false);
	let wrapper: HTMLDivElement | undefined = $state();
	let width = $state(0),
		visibleTop = $state(0),
		viewportHeight = $state(0),
		focused = $state<{ index: number; item: DeckLibraryItem; revision: string } | null>(null);
	let subscription: ResourceSubscription | undefined = $state();
	const heights = new Map<string, number>();
	let anchor: {
		deckId: string | null;
		index: number;
		intra: number;
		queryKey: string;
		revision: string;
		account: string;
	} | null = null;
	let positionError = $state('');
	let focusError = $state('');
	const locateAttempts = new DeckLibraryLocateAttempts<
		NonNullable<Awaited<ReturnType<DeckLibraryWindow['locateAndLoad']>>>
	>();
	let layingOut = false,
		layoutPending = false;
	let measuredOrigin: number | undefined;
	let focusNode: HTMLElement | null = null;
	let restoreFocus: HTMLElement | null = null;
	let alive = false,
		scheduled = false,
		positioned = false;
	const library = untrack(
		() =>
			new DeckLibraryWindow(
				async (query, offset, limit, revision, signal, owned) => {
					if (demoSession && page.revision.startsWith('[')) {
						const local = await demoDeckLibrary(demoSession, query, offset, limit);
						return revision && revision !== local.revision
							? { kind: 'RevisionChanged', revision: local.revision }
							: local;
					}
					return readDeckLibraryJSON<
						DeckLibraryPage | { kind: 'RevisionChanged'; revision: string }
					>(
						`/api/v1/mtg/deck-library?${deckLibraryParams(query, offset, limit, revision)}`,
						signal,
						() => owned() && alive && !terminal,
						() => workspaceSavedState.expire()
					);
				},
				() => {
					version++;
					schedule();
				},
				capture
			)
	);
	const current = $derived.by(() => {
		version;
		return library.current ?? page;
	});
	const span = $derived.by(() => {
		version;
		return library.span;
	});
	const metrics = $derived(deckLibraryTileMetrics(view, width));
	const columns = $derived(metrics.columns);
	const tileWidth = $derived(metrics.tileWidth);
	const estimatedHeight = $derived(metrics.estimatedHeight);
	const geometry = $derived.by(() => {
		version;
		return deckLibraryGeometry(span, columns, estimatedHeight, heights, (index) =>
			library.at(index)
		);
	});
	const rows = $derived(
		deckLibraryMountedRows(
			geometry.base,
			geometry.offsets,
			visibleTop,
			viewportHeight,
			columns,
			geometry.rowAt,
			focused?.index
		)
	);
	const tiles = $derived.by(() => {
		version;
		const freshFocus = focused
			? library.loaded().find(({ item }) => item.id === focused?.item.id)
			: undefined;
		return deckLibraryTiles(
			rows
				.flatMap((row) =>
					Array.from({ length: columns }, (_, i) => (geometry.base + row) * columns + i)
				)
				.filter((index) => index >= span.start && index < span.end),
			(index) => library.at(index),
			freshFocus ?? focused
		);
	});
	async function locate(deckId: string, owns: () => boolean, preserveSpan = false) {
		return library.locateAndLoad(
			deckId,
			async (query, id, revision, signal, current) => {
				if (demoSession && revision.startsWith('[')) {
					const local = await demoDeckLibrary(demoSession, query, 0, Number.MAX_SAFE_INTEGER);
					if (local.revision !== revision)
						return { kind: 'RevisionChanged', revision: local.revision };
					const position = local.items.findIndex((item) => item.id === id);
					return {
						query,
						queryKey: local.queryKey,
						revision,
						deckId: id,
						offset: position < 0 ? null : position,
						matchingTotal: local.matchingTotal
					};
				}
				const params = deckLibraryParams(query, 0, 200, revision);
				params.set('deckId', id);
				return readDeckLibraryJSON<
					DeckLibraryLocation | { kind: 'RevisionChanged'; revision: string }
				>(`/api/v1/mtg/deck-library/locate?${params}`, signal, current, () =>
					workspaceSavedState.expire()
				);
			},
			new AbortController().signal,
			owns,
			preserveSpan
		);
	}
	function retryPosition() {
		locateAttempts.retry();
		focusError = '';
		positionError = '';
		schedule();
	}
	async function reconcileFocus() {
		const retained = focused;
		if (!retained) return;
		const account = accountId,
			queryKey = library.current?.queryKey;
		const owns = () =>
			alive &&
			!terminal &&
			accountId === account &&
			library.current?.queryKey === queryKey &&
			focused?.item.id === retained.item.id;
		let fresh = library.loaded().find(({ item }) => item.id === retained.item.id);
		if (!fresh && retained.revision !== library.current?.revision) {
			const attemptedRevision = library.current?.revision,
				attemptedIdentity = library.identity;
			const result = await locateAttempts.run(
				'focus',
				JSON.stringify([account, queryKey, attemptedRevision, retained.item.id, attemptedIdentity]),
				() => locate(retained.item.id, owns, true)
			);
			if (!owns()) return;
			if (result.kind === 'Skipped') return;
			if (result.kind === 'Failed') {
				if (
					library.current?.revision !== attemptedRevision ||
					library.identity !== attemptedIdentity
				)
					return;
				focusError =
					result.cause instanceof Error
						? language.message(result.cause.message)
						: language.t('ui.Focused.Deck.position.could.not.be.restored');
				return;
			}
			const location = result.value;
			focusError = '';
			if (!location || !owns() || location.identity !== library.identity) return;
			fresh =
				location.index === null
					? undefined
					: library.loaded().find(({ item }) => item.id === retained.item.id);
			if (location.index === null) {
				focused = null;
				library.retain(null);
				return;
			}
		}
		if (fresh && owns()) {
			focusError = '';
			focused = { ...fresh, revision: library.current!.revision };
			library.retain(fresh.item);
		}
	}
	$effect(() => {
		const seed = page,
			account = accountId;
		untrack(() => {
			if (terminal) return;
			focused = null;
			positioned = false;
			anchor = null;
			positionError = '';
			focusError = '';
			heights.clear();
			library.seed(account, seed);
			selectedFormat = seed.query.format;
			selectedColors = [...(seed.query.colors ?? [])];
			selectedSort = seed.query.sort;
			positioned = false;
			if (enhanced) schedule();
		});
	});
	function capture() {
		if (focusNode && document.activeElement === focusNode) restoreFocus = focusNode;
		if (!enhanced || !wrapper || !positioned || terminal || anchor) return;
		const relative = -wrapper.getBoundingClientRect().top;
		const captured = captureBrowseAnchor(
			relative,
			(top) => geometry.rowAt(top),
			(index) => geometry.offsets[index] ?? 0
		);
		const index = Math.max(span.start, (geometry.base + captured.index) * columns);
		const item = library.at(index);
		anchor = {
			deckId: item?.id ?? null,
			index,
			intra: captured.intra,
			queryKey: current.queryKey,
			revision: current.revision,
			account: accountId
		};
	}
	function schedule() {
		if (!alive) return;
		if (layingOut) {
			layoutPending = true;
			return;
		}
		if (scheduled) return;
		scheduled = true;
		requestAnimationFrame(() => {
			scheduled = false;
			void layout();
		});
	}
	function restoreKeyboardFocus() {
		if (
			restoreFocus?.isConnected &&
			focused &&
			restoreFocus.dataset.libraryId === focused.item.id &&
			(document.activeElement === document.body || document.activeElement === restoreFocus)
		) {
			restoreFocus.focus({ preventScroll: true });
		}
		restoreFocus = null;
	}
	async function layout() {
		if (layingOut) {
			layoutPending = true;
			return;
		}
		layingOut = true;
		try {
			if (!alive || !wrapper || terminal) return;
			await reconcileFocus();
			if (!alive || !wrapper || terminal) return;
			const priorWidth = width;
			const rect = wrapper.getBoundingClientRect();
			const origin = rect.top + window.scrollY;
			if (priorWidth !== rect.width) {
				capture();
				heights.clear();
				width = rect.width;
				version++;
			}
			if (measuredOrigin !== undefined && !anchor) {
				const shift = browseOriginShift(measuredOrigin, origin, window.scrollY, 0);
				if (shift) window.scrollTo({ top: window.scrollY + shift, behavior: 'instant' });
			}
			await tick();
			if (!alive || !wrapper || terminal) return;
			restoreKeyboardFocus();
			if (anchor) {
				const captured = anchor;
				let index = captured.index;
				const owns = () =>
					alive &&
					!terminal &&
					accountId === captured.account &&
					library.current?.queryKey === captured.queryKey;
				if (!owns()) {
					anchor = null;
					return;
				}
				const residentAnchor = captured.deckId
					? library.loaded().find(({ item }) => item.id === captured.deckId)
					: undefined;
				if (residentAnchor) {
					library.activateLoadedLocation(
						residentAnchor.index,
						residentAnchor.item.id,
						library.current!.revision,
						library.identity
					);
					index = residentAnchor.index;
				} else if (captured.deckId && captured.revision !== library.current?.revision) {
					const attemptedRevision = library.current?.revision,
						attemptedIdentity = library.identity;
					const result = await locateAttempts.run(
						'anchor',
						JSON.stringify([
							captured.account,
							captured.queryKey,
							attemptedRevision,
							captured.deckId,
							attemptedIdentity
						]),
						() => locate(captured.deckId!, owns)
					);
					if (!owns()) {
						anchor = null;
						return;
					}
					if (result.kind === 'Skipped') return;
					if (result.kind === 'Failed') {
						if (
							library.current?.revision !== attemptedRevision ||
							library.identity !== attemptedIdentity
						)
							return;
						positionError =
							result.cause instanceof Error
								? language.message(result.cause.message)
								: language.t('ui.Saved.Deck.position.could.not.be.restored');
						return;
					}
					const located = result.value;
					if (!located || !owns() || located.identity !== library.identity) {
						anchor = null;
						return;
					}
					if (located.index === null) {
						// The anchor Deck left this query. Keep the current visible span and release it.
						anchor = null;
						positionError = '';
						layoutPending = true;
						return;
					}
					if (
						!library.activateLoadedLocation(
							located.index,
							captured.deckId,
							located.revision,
							located.identity
						)
					) {
						positionError = language.t('ui.Saved.Deck.position.could.not.be.restored.Try.again');
						return;
					}
					index = located.index;
				} else if (captured.deckId) {
					index = library.loaded().find(({ item }) => item.id === captured.deckId)?.index ?? index;
				}
				await tick();
				if (!owns()) {
					anchor = null;
					return;
				}
				anchor = null;
				positionError = '';
				const row = Math.max(
					0,
					Math.min(geometry.offsets.length - 2, Math.floor(index / columns) - geometry.base)
				);
				window.scrollTo({
					top: browseAnchorScrollTop(
						wrapper.getBoundingClientRect().top + window.scrollY,
						geometry.offsets[row] ?? 0,
						captured.intra,
						0
					),
					behavior: 'instant'
				});
			}

			await tick();
			if (!alive || !wrapper || terminal) return;
			restoreKeyboardFocus();
			measuredOrigin = wrapper.getBoundingClientRect().top + window.scrollY;
			if (!positioned) {
				positioned = true;
				restoreInitialBrowsePosition(window, window.scrollY, page.offset, measuredOrigin, null);
			}
			const measured = measureBrowseViewport(window, wrapper);
			viewportHeight = measured.height;
			visibleTop = Math.max(0, measured.visibleTop);
			const firstRow = geometry.rowAt(visibleTop),
				lastRow = geometry.rowAt(visibleTop + viewportHeight);
			const first = Math.max(span.start, (geometry.base + firstRow) * columns),
				last = Math.min(span.end, (geometry.base + lastRow + 1) * columns);
			const mountedStart = Math.max(
				span.start,
				(geometry.base + Math.max(0, firstRow - 2)) * columns
			);
			library.setVisible(mountedStart, Math.min(span.end, mountedStart + 200), first);
			const ids = new Set(library.loaded().map(({ item }) => item.id));
			if (focused) ids.add(focused.item.id);
			let pruned = false;
			for (const id of heights.keys())
				if (!ids.has(id)) {
					capture();
					heights.delete(id);
					pruned = true;
				}
			if (pruned) {
				version++;
				schedule();
			}
			if (span.start > 0 && visibleTop < 100) void library.loadEarlier();
			if (nextLoadedRange(span, last, current.matchingTotal, columns * 3) !== null)
				void library.loadLater();
			const logical = Math.floor(first / current.limit) + 1;
			if (
				route.url.pathname === '/mtg/decks' &&
				!route.url.searchParams.has('deck') &&
				route.url.searchParams.get('dirPage') !== String(logical)
			) {
				const url = new URL(route.url.href);
				url.searchParams.set('dirPage', String(logical));
				replaceState(url, route.state);
			}
		} catch (cause) {
			anchor = null;
			if (alive && !terminal)
				positionError =
					cause instanceof Error
						? language.message(cause.message)
						: language.t('ui.Saved.Deck.position.could.not.be.restored');
		} finally {
			layingOut = false;
			if (layoutPending) {
				layoutPending = false;
				schedule();
			}
		}
	}
	function measure(node: HTMLElement, item: DeckLibraryItem) {
		const measurement = deckLibraryMeasurement(item, (id, height) => {
			if (Math.abs((heights.get(id) ?? 0) - height) > 0.5) {
				capture();
				heights.set(id, height);
				version++;
				schedule();
			}
		});
		const read = () => {
			if (!node.classList.contains('retained-outside'))
				measurement.measure(node.getBoundingClientRect().height);
		};
		const observer = new ResizeObserver(read);
		observer.observe(node);
		return {
			update(item: DeckLibraryItem) {
				measurement.update(item);
				read();
			},
			destroy: () => observer.disconnect()
		};
	}

	function href(id: string) {
		return deckLibraryTileHref(route.url, id);
	}
	function pageHref(offset: number) {
		return deckLibraryPageHref(route.url, offset);
	}
	async function filter(event: SubmitEvent) {
		if (!enhanced) return;
		event.preventDefault();
		const form = event.currentTarget as HTMLFormElement;
		const values = new FormData(form);
		const url = deckLibraryFilterUrl(route.url, values.entries());
		filterOpen = false;
		await goto(url);
	}
	function changeView(next: 'grid' | 'compact') {
		view = next;
		heights.clear();
		version++;
		schedule();
	}
	function toggleExportMode() {
		selectingForExport = !selectingForExport;
		if (!selectingForExport) selectedDeckIds = [];
	}
	function handleTileFocus(index: number, item: DeckLibraryItem, event: FocusEvent) {
		focusNode = event.currentTarget as HTMLElement;
		focused = { index, item, revision: current.revision };
		library.retain(item);
		if (index >= span.end - columns) void library.loadLater();
	}
	function handleTileBlur() {
		void tick().then(() => {
			if (restoreFocus === focusNode && document.activeElement === document.body) return;
			if (wrapper && !wrapper.contains(document.activeElement)) {
				focusNode = null;
				focused = null;
				library.retain(null);
			}
		});
	}
	function openMissingExport(event: MouseEvent) {
		missingExportTrigger = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
		missingExportOpen = true;
	}
	function clearSelection() {
		selectedDeckIds = [];
	}
	function cancelSelection() {
		selectingForExport = false;
		selectedDeckIds = [];
	}
	onMount(() => {
		alive = true;
		if (wrapper) {
			// Start the virtual layout from the server-rendered grid geometry to avoid a hydration jump.
			width = wrapper.getBoundingClientRect().width;
			for (const tile of wrapper.querySelectorAll<HTMLElement>('[data-library-id]'))
				heights.set(tile.dataset.libraryId!, tile.getBoundingClientRect().height);
		}
		enhanced = true;
		library.seed(accountId, page);
		const observer = new ResizeObserver(() => schedule());
		if (wrapper) observer.observe(wrapper);
		const scroll = () => schedule();
		window.addEventListener('scroll', scroll, { passive: true });
		window.addEventListener('resize', scroll);
		subscription = workspaceSavedState.subscribe({
			topics: ['decks', 'inventory'],
			clear: () => {
				terminal = true;
				library.clear();
				positionError = '';
				focusError = '';
				locateAttempts.clear();
				focused = null;
				heights.clear();
				selectedDeckIds = [];
				selectingForExport = false;
				missingExportOpen = false;
			},
			refresh: async (lease) => {
				if (demoSession) return;
				const account = accountId,
					query = page.queryKey;
				const current = () =>
					lease.current() && alive && !terminal && accountId === account && page.queryKey === query;
				await library.refresh(current);
				if (current() && library.error) throw new Error(library.error);
			}
		});
		schedule();
		return () => {
			alive = false;
			observer.disconnect();
			window.removeEventListener('scroll', scroll);
			window.removeEventListener('resize', scroll);
			subscription?.dispose();
			library.clear();
		};
	});
</script>

<SavedStateStatus resource={subscription} />
{#if !terminal}
	<DeckLibraryToolbar
		{directoryFormId}
		{page}
		{current}
		{enhanced}
		q={route.url.searchParams.get('q')}
		{view}
		{analysisUnavailable}
		{selectingForExport}
		bind:selectedFormat
		bind:selectedColors
		{selectedSort}
		bind:filterOpen
		onFilter={filter}
		onSortBy={sortBy}
		onViewChange={changeView}
		onToggleExport={toggleExportMode}
	/>
	<ActiveFilterChips
		chips={libraryChips}
		onRemove={removeLibraryChip}
		onClear={clearLibraryChips}
	/>
	<DeckLibrarySelectionBar
		{enhanced}
		{selectingForExport}
		{analysisUnavailable}
		{selectedDeckIds}
		{atSelectionLimit}
		onOpenMissing={openMissingExport}
		onClear={clearSelection}
		onCancel={cancelSelection}
	/>

	{#if positionError || focusError}<p role="alert">
			{focusError || positionError}
			<Button class="directory-action" onclick={retryPosition}>
				{language.t('ui.Retry.position')}
			</Button>
		</p>{/if}
	{#if enhanced && library.error}<p role="alert">
			{library.error}
			<Button class="directory-action" onclick={() => library.retry()}>
				{language.t('ui.Retry')}
			</Button>
		</p>{/if}
	{#snippet tile(item: DeckLibraryItem, index: number, virtual = false)}
		{@const position = deckLibraryTilePosition(
			index,
			span,
			columns,
			geometry.base,
			geometry.offsets,
			tileWidth
		)}
		<DeckLibraryTile
			{item}
			{index}
			{virtual}
			top={position.top}
			left={position.left}
			width={tileWidth}
			offscreen={position.offscreen}
			selected={selectedDeckIds.includes(item.id)}
			{selectingForExport}
			{analysisUnavailable}
			{atSelectionLimit}
			href={href(item.id)}
			{measure}
			onToggleSelection={toggleDeckSelection}
			onFocus={handleTileFocus}
			onBlur={handleTileBlur}
		/>
	{/snippet}
	<div
		bind:this={wrapper}
		class:virtual={enhanced}
		class="deck-library"
		class:compact={view === 'compact'}
		style:height={enhanced ? `${geometry.total}px` : undefined}
		aria-label={language.t('ui.Deck.Library')}
	>
		{#if enhanced}{#each tiles as entry (entry.key)}
				{#if entry.item}{@render tile(entry.item, entry.index, true)}{:else}<div
						class="loading-tile virtual-tile"
						style:top={`${geometry.offsets[Math.floor(entry.index / columns) - geometry.base] ?? 0}px`}
						style:left={`${(entry.index % columns) * (tileWidth + 24)}px`}
						style:width={`${tileWidth}px`}
						style:min-height={`${estimatedHeight}px`}
						aria-label={language.t('ui.Loading.Deck')}
					></div>{/if}
			{/each}{:else}{#each page.items as item, index (item.id)}{@render tile(
					item,
					page.offset + index
				)}{/each}{/if}
	</div>
	{#if !current.matchingTotal}<section class="panel empty-state welcome">
			<Layers size={20} aria-hidden="true" class="mx-auto mb-2 text-text-muted" />
			<p>
				{current.globalTotal
					? language.t('ui.No.decks.match.these.filters')
					: language.t('ui.No.decks.yet')}
			</p>
		</section>{/if}
	<DeckLibraryPagination {enhanced} {page} {pageHref} />
	{#if !analysisUnavailable}
		<MissingCardsDialog
			bind:open={missingExportOpen}
			deckIds={selectedDeckIds}
			returnFocus={missingExportTrigger}
		/>
	{/if}
{/if}

<style>
	.deck-library {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
		gap: 24px;
		margin-top: 1rem;
	}
	.empty-state {
		padding: 3rem 1rem;
		text-align: center;
		color: var(--color-text-secondary);
	}
	.virtual {
		display: block;
		position: relative;
		overflow-anchor: none;
	}
	.virtual-tile {
		position: absolute;
	}
	.loading-tile {
		background: var(--color-card);
		border-radius: 0.375rem;
	}
	:global(.directory-action) {
		min-height: 44px;
	}
	@media (min-width: 362px) and (max-width: 495px) {
		.deck-library {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
