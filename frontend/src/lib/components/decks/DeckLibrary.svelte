<script lang="ts">
	import { demoDeckLibrary } from '#lib/demo/decks.ts';
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import Download from '@lucide/svelte/icons/download';
	import Layers from '@lucide/svelte/icons/layers';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import List from '@lucide/svelte/icons/list';
	import Search from '@lucide/svelte/icons/search';
	import OwnershipProgress from './OwnershipProgress.svelte';
	import { cachedCardImage, cardImageSrc } from '#lib/cards/card-image.ts';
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
	import ActionMenu from '#lib/components/ui/menu/ActionMenu.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import FilterPopover from '#lib/components/ui/popover/FilterPopover.svelte';
	import SavedStateStatus from '#lib/saved-state/SavedStateStatus.svelte';
	import MissingCardsDialog from './MissingCardsDialog.svelte';
	import { MAX_MISSING_EXPORT_DECKS } from '@spellbook/contracts/decks.ts';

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
	let view = $state<'grid' | 'compact'>('grid');
	let filterOpen = $state(false);
	let selectingForExport = $state(false);
	let selectedDeckIds = $state<string[]>([]);
	let missingExportOpen = $state(false);
	let missingExportTrigger = $state<HTMLElement | null>(null);
	const atSelectionLimit = $derived(selectedDeckIds.length >= MAX_MISSING_EXPORT_DECKS);
	function toggleDeckSelection(id: string) {
		if (selectedDeckIds.includes(id)) {
			selectedDeckIds = selectedDeckIds.filter((entry) => entry !== id);
			return;
		}
		if (selectedDeckIds.length >= MAX_MISSING_EXPORT_DECKS) return;
		selectedDeckIds = [...selectedDeckIds, id];
	}
	let selectedFormat = $state(untrack(() => page.query.format));
	let selectedSort = $state(untrack(() => page.query.sort));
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
	const columns = $derived(
		view === 'compact'
			? 1
			: width >= 330 && width < 464
				? 2
				: Math.max(1, Math.floor((width + 24) / 244))
	);
	const tileWidth = $derived(width > 0 ? (width - (columns - 1) * 24) / columns : 220);
	const estimatedHeight = $derived(view === 'compact' ? 100 : ((tileWidth - 26) * 680) / 488 + 205);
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
		const url = new URL(route.url.href);
		url.searchParams.set('deck', id);
		url.searchParams.delete('flow');
		return url.pathname + url.search;
	}
	function pageHref(offset: number) {
		const url = new URL(route.url.href);
		url.searchParams.set('dirPage', String(Math.floor(offset / 200) + 1));
		return url.pathname + url.search;
	}
	async function filter(event: SubmitEvent) {
		if (!enhanced) return;
		event.preventDefault();
		const form = event.currentTarget as HTMLFormElement;
		const values = new FormData(form),
			url = new URL(route.url.href);
		for (const key of ['dirQ', 'dirFormat', 'dirSort', 'dirPage', 'dirOwnership'])
			url.searchParams.delete(key);
		for (const [key, value] of values)
			if (key !== 'q' && typeof value === 'string' && value) url.searchParams.append(key, value);
		url.searchParams.set('dirPage', '1');
		filterOpen = false;
		await goto(url);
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
	{#snippet toolbarMenus()}
		<FilterPopover
			bind:open={filterOpen}
			active={!!selectedFormat}
			label={language.t('ui.Filter.decks')}
		>
			{@render filterChoices()}
			<Button type="submit" form={directoryFormId} variant="secondary">
				{language.t('ui.Apply.filters')}
			</Button>
		</FilterPopover>
		<ActionMenu
			label={language.t('ui.Sort.decks')}
			variant="toolbar"
			items={[
				{ label: language.t('ui.Recently.edited'), onSelect: () => void sortBy('updated:desc') },
				{ label: language.t('ui.Name.A.to.Z'), onSelect: () => void sortBy('name:asc') },
				{ label: language.t('ui.Name.Z.to.A'), onSelect: () => void sortBy('name:desc') }
			]}
		>
			{#snippet trigger()}<ArrowUpDown size={16} aria-hidden="true" class="shrink-0" />{language.t(
					'ui.Sort'
				)}{/snippet}
		</ActionMenu>
	{/snippet}
	{#snippet exportToggle()}
		<Button
			variant={selectingForExport ? 'default' : 'secondary'}
			aria-pressed={selectingForExport}
			onclick={() => {
				selectingForExport = !selectingForExport;
				if (!selectingForExport) selectedDeckIds = [];
			}}
		>
			<Download size={16} aria-hidden="true" class="shrink-0" />{language.t(
				'missingExport.actionShort'
			)}
		</Button>
	{/snippet}
	<form id={directoryFormId} class="directory-controls" method="GET" onsubmit={filter}>
		{#if route.url.searchParams.get('q')}<input
				type="hidden"
				name="q"
				value={route.url.searchParams.get('q') ?? ''}
			/>{/if}
		<div class="directory-search search-field">
			<Search size={16} aria-hidden="true" class="shrink-0" />
			<input
				class="input"
				type="search"
				aria-label={language.t('ui.Search.decks')}
				placeholder={language.t('ui.Search.decks')}
				name="dirQ"
				value={page.query.query}
				maxlength="200"
			/>
		</div>
		{#if enhanced}<input type="hidden" name="dirFormat" value={selectedFormat} />{/if}
		{#if enhanced}
			<input type="hidden" name="dirSort" value={selectedSort} />
			{@render toolbarMenus()}
		{:else}
			<!-- Reserves the enhanced toolbar geometry until hydration; native controls serve no-JS. -->
			<div class="js-only toolbar-placeholder" aria-hidden="true" inert>
				{@render toolbarMenus()}
			</div>
			<details class="directory-filters no-js-only">
				<summary>{language.t('ui.Filter')}</summary>{@render filterChoices()}
			</details>
			<label class="no-js-only">
				{language.t('ui.Sort')}
				<select name="dirSort" value={page.query.sort}>
					<option value="updated:desc">{language.t('ui.Recently.edited')}</option><option
						value="name:asc"
					>
						{language.t('ui.Name.A.to.Z')}
					</option><option value="name:desc">{language.t('ui.Name.Z.to.A')}</option>
				</select>
			</label>
			<Button variant="secondary" type="submit" class="no-js-only">
				{language.t('ui.Search')}
			</Button>
		{/if}
		{#if analysisUnavailable}<p role="status">{language.t('demo.localAnalysis')}</p>{:else}<label
				class="ownership-filter"
			>
				<span>{language.t('ui.Ownership')}</span>
				<select
					class="input"
					name="dirOwnership"
					value={page.query.ownership ?? 'all'}
					onchange={(event) => event.currentTarget.form?.requestSubmit()}
				>
					<option value="all">{language.t('ui.All')}</option><option value="complete">
						{language.t('ui.Complete')}
					</option><option value="in-progress">{language.t('ui.In.Progress')}</option>
				</select>
			</label>{/if}
		<div class="view-toggle" aria-label={language.t('ui.Deck.view')}>
			<Button
				variant={view === 'grid' ? 'default' : 'secondary'}
				aria-pressed={view === 'grid'}
				onclick={() => {
					view = 'grid';
					heights.clear();
					version++;
					schedule();
				}}
			>
				<LayoutGrid size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.Grid')}
			</Button><Button
				variant={view === 'compact' ? 'default' : 'secondary'}
				aria-pressed={view === 'compact'}
				onclick={() => {
					view = 'compact';
					heights.clear();
					version++;
					schedule();
				}}
			>
				<List size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.Compact.table')}
			</Button>
		</div>
		{#if current.globalTotal > 0 && !analysisUnavailable}
			{#if enhanced}{@render exportToggle()}{:else}<div
					class="js-only toolbar-placeholder"
					aria-hidden="true"
					inert
				>
					{@render exportToggle()}
				</div>{/if}
		{/if}
		<p class="directory-total">
			{current.matchingTotal.toLocaleString(
				language.locale
			)}{#if current.matchingTotal !== current.globalTotal}
				of {current.globalTotal.toLocaleString(language.locale)}{/if}
			{language.t('ui.decks')}
		</p>
	</form>
	{#if enhanced && selectingForExport && !analysisUnavailable}
		<div class="selection-bar" role="region" aria-label={language.t('missingExport.selectDecks')}>
			<span class="selection-count">
				{language.t(`missingExport.selectedCount.${language.plural(selectedDeckIds.length)}`, {
					count: language.number(selectedDeckIds.length)
				})}
				{#if atSelectionLimit}
					<small class="selection-limit">
						· {language.t('missingExport.selectionLimit', {
							max: language.number(MAX_MISSING_EXPORT_DECKS)
						})}
					</small>
				{/if}
			</span>
			<div class="selection-actions">
				<Button
					variant="default"
					disabled={selectedDeckIds.length === 0}
					onclick={(event) => {
						missingExportTrigger =
							event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
						missingExportOpen = true;
					}}
				>
					{language.t('missingExport.action')}
				</Button>
				{#if selectedDeckIds.length > 0}
					<Button variant="ghost" onclick={() => (selectedDeckIds = [])}>
						{language.t('missingExport.clearSelection')}
					</Button>
				{/if}
				<Button
					variant="secondary"
					onclick={() => {
						selectingForExport = false;
						selectedDeckIds = [];
					}}
				>
					{language.t('ui.Cancel')}
				</Button>
			</div>
		</div>
	{/if}
	{#snippet filterChoices()}
		<label class="format-filter">
			{language.t('ui.Format')}
			<select
				class="input"
				aria-label={language.t('ui.Format')}
				name={enhanced ? undefined : 'dirFormat'}
				bind:value={selectedFormat}
			>
				<option value="">
					{language.t('ui.All.formats')}
				</option>{#each ['Commander', 'Standard', 'Modern', 'Pioneer', 'Legacy', 'Vintage', 'Pauper', 'Brawl', 'Casual'] as format}<option
						value={format}
					>
						{format}
					</option>{/each}
			</select>
		</label>
	{/snippet}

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
		<a
			class="library-card"
			class:selected={selectingForExport && selectedDeckIds.includes(item.id)}
			title={item.name}
			class:virtual-tile={virtual}
			class:retained-outside={virtual && position.offscreen}
			style:top={virtual ? `${position.top}px` : undefined}
			style:left={virtual ? `${position.left}px` : undefined}
			style:width={virtual ? `${tileWidth}px` : undefined}
			href={href(item.id)}
			data-library-id={item.id}
			use:measure={item}
			onclick={(event) => {
				if (selectingForExport && !analysisUnavailable) {
					event.preventDefault();
					toggleDeckSelection(item.id);
				}
			}}
			onfocus={(event) => {
				focusNode = event.currentTarget;
				focused = { index, item, revision: current.revision };
				library.retain(item);
				if (index >= span.end - columns) void library.loadLater();
			}}
			onblur={() => {
				void tick().then(() => {
					if (restoreFocus === focusNode && document.activeElement === document.body) return;
					if (wrapper && !wrapper.contains(document.activeElement)) {
						focusNode = null;
						focused = null;
						library.retain(null);
					}
				});
			}}
		>
			<div class="library-cover">
				{#if item.imageUri}<img
						src={cardImageSrc(item.imageUri)}
						{@attach cachedCardImage(item.imageUri)}
						alt=""
						loading="lazy"
						width="488"
						height="680"
					/>{:else}<div class="library-placeholder" aria-hidden="true">
						<Layers size={40} strokeWidth={1.4} aria-hidden="true" />
					</div>{/if}
			</div>
			<div class="deck-name">
				{#if selectingForExport && !analysisUnavailable}
					<input
						type="checkbox"
						class="deck-select-checkbox"
						checked={selectedDeckIds.includes(item.id)}
						disabled={atSelectionLimit && !selectedDeckIds.includes(item.id)}
						aria-label={language.t('missingExport.selectDeckAria', { name: item.name })}
						onclick={(event) => {
							event.stopPropagation();
							toggleDeckSelection(item.id);
						}}
					/>
				{/if}
				<strong>{item.name}</strong>
				{#if item.assembled}<span class="assembled-badge">{language.t('deck.assembled')}</span>{/if}
			</div>
			<span class="deck-format">
				<i
					class={`ms ms-${item.format.toLowerCase() === 'commander' ? 'commander' : 'deck'}`}
					aria-hidden="true"
				></i>{item.format}
			</span>
			<span class="deck-quantity">
				{item.quantity.toLocaleString(language.locale)}<span>
					{language.t('sentence.p0.cards', { p0: String(' ') })}
				</span>
			</span>
			{#if item.availability}<OwnershipProgress {...item.availability} />
				{#if item.availability.conflict > 0}<span class="library-conflict">
						{language.t('deck.allocation.conflict.short', {
							count: item.availability.conflict.toLocaleString(language.locale)
						})}
					</span>{:else if item.availability.inOtherDecks > 0}<span class="library-in-other">
						{language.t('deck.allocation.inOtherDecks.short', {
							count: item.availability.inOtherDecks.toLocaleString(language.locale)
						})}
					</span>{/if}{/if}
			<small class="deck-edited">
				{language.t('ui.Edited')}
				{new Date(item.updatedAt).toLocaleDateString('en-GB')}
			</small>
		</a>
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
	{#if !enhanced}<nav aria-label={language.t('ui.Deck.Library.pages')}>
			{#if page.offset > 0}<a href={pageHref(Math.max(0, page.offset - page.limit))}>
					{language.t('ui.Previous')}
				</a>{/if}{#if page.offset + page.items.length < page.matchingTotal}<a
					href={pageHref(page.offset + page.limit)}
				>
					{language.t('ui.Next')}
				</a>{/if}
		</nav>{/if}
	{#if !analysisUnavailable}
		<MissingCardsDialog
			bind:open={missingExportOpen}
			deckIds={selectedDeckIds}
			returnFocus={missingExportTrigger}
		/>
	{/if}
{/if}

<style>
	.compact .library-card {
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 2fr);
		align-items: center;
	}
	.compact .library-cover,
	.compact .deck-edited {
		display: none;
	}
	.compact .deck-name {
		grid-row: span 2;
	}
	.compact .library-card :global(.ownership) {
		grid-column: 3;
		grid-row: 1 / span 2;
	}

	@media (max-width: 480px) {
		.compact .library-card {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		}
		.compact .deck-name {
			grid-column: 1 / -1;
			grid-row: auto;
		}
		.compact .library-card :global(.ownership) {
			grid-column: 1 / -1;
			grid-row: auto;
		}
	}

	.deck-library {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr));
		gap: 24px;
		margin-top: 1rem;
	}
	.library-card {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		min-width: 0;
		box-sizing: border-box;
		padding: 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		background: var(--color-surface);
		color: var(--color-text-primary);
		text-decoration: none;
	}
	.library-card:hover,
	.library-card:focus-visible,
	.library-card.selected {
		border-color: var(--color-accent);
	}
	.library-card.selected {
		box-shadow: 0 0 0 2px var(--color-accent);
	}
	.selection-bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		padding: 0.625rem 0.875rem;
		margin: 0.75rem 0 0.25rem;
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
		background: var(--color-surface);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.selection-count {
		font-weight: 500;
	}
	.selection-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.deck-select-checkbox {
		flex: 0 0 auto;
		margin-top: 0.2rem;
	}
	.library-card:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
	.library-card:hover strong {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.library-cover img,
	.library-placeholder {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 488 / 680;
		object-fit: contain;
		border-radius: 0.5rem;
	}
	.library-placeholder {
		display: grid;
		place-items: center;
		background: var(--color-stone);
		color: var(--color-text-muted);
	}
	.deck-name {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		min-width: 0;
	}
	.library-card strong {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		min-height: 2.6rem;
		overflow: hidden;
		font-family: var(--font-display);
		font-size: var(--text-body);
		line-height: var(--text-body--line-height);
		font-weight: 400;
		overflow-wrap: anywhere;
	}
	.deck-format,
	.deck-quantity,
	.deck-edited {
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-variant-numeric: tabular-nums;
	}
	.deck-format {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		overflow-wrap: anywhere;
	}
	.deck-format .ms {
		color: var(--color-role-commander);
	}
	.deck-edited {
		color: var(--color-text-muted);
		margin-top: auto;
	}
	.directory-controls {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.75rem;
		margin-bottom: 0.5rem;
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
	}
	.ownership-filter {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--color-text-secondary);
		white-space: nowrap;
	}
	.ownership-filter select {
		width: auto;
	}
	.view-toggle {
		display: inline-flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.directory-search {
		flex: 1 1 16rem;
	}
	.toolbar-placeholder {
		display: contents;
	}
	.directory-total {
		color: var(--color-text-muted);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-variant-numeric: tabular-nums;
		margin: 0 0 0 0.5rem;
	}
	.format-filter {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
	}
	.directory-filters > summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		padding: 0.5rem;
		cursor: pointer;
	}
	.empty-state {
		padding: 3rem 1rem;
		text-align: center;
		color: var(--color-text-secondary);
	}
	.assembled-badge {
		display: inline-block;
		margin-left: 0.375rem;
		padding: 0.0625rem 0.375rem;
		border-radius: 999px;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-weight: 500;
		color: var(--color-text-primary);
		vertical-align: middle;
	}
	.library-conflict,
	.library-in-other {
		display: block;
		margin-top: 0.25rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-weight: 500;
	}
	.library-conflict {
		color: var(--color-destructive, var(--color-danger, var(--color-warning)));
	}
	.library-in-other {
		color: var(--color-warning);
	}
	.virtual {
		display: block;
		position: relative;
		overflow-anchor: none;
	}
	.virtual-tile {
		position: absolute;
	}
	.virtual-tile.retained-outside {
		width: 1px !important;
		height: 1px;
		overflow: hidden;
		clip-path: inset(100%);
	}
	.loading-tile {
		background: var(--color-stone);
		border-radius: 0.375rem;
	}
	:global(.directory-action) {
		min-height: 44px;
	}
	nav {
		display: flex;
		gap: 1rem;
		margin-top: 1rem;
	}
	nav a {
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		padding: 0.5rem;
	}
	@media (max-width: 900px) {
		.directory-search {
			flex-basis: 100%;
		}
		.directory-total {
			margin-left: auto;
		}
	}
	@media (min-width: 362px) and (max-width: 495px) {
		.deck-library {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
