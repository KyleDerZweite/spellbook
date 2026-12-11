<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { printingLanguageOptions, DEFAULT_SEARCH_LANGUAGES } from '#lib/search/languages.ts';
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import SearchBar from './SearchBar.svelte';
	import SearchFilters from './SearchFilters.svelte';
	import { formatColorExpression } from '#lib/search/color-filters.ts';
	import SearchResults from './SearchResults.svelte';
	import CardDetail from '#lib/components/cards/CardDetail.svelte';
	import CardBrowsingActions from '#lib/components/cards/CardBrowsingActions.svelte';
	import { workspaceSavedState } from '#lib/saved-state/workspace.svelte.ts';
	import {
		createDeckAdditionDraft,
		createInventoryAdditionDraft
	} from '#lib/cards/addition-drafts.ts';
	import { cardImageCache, isCacheableScryfallImageUrl } from '#lib/cards/image-cache.ts';
	import NativeRangeNavigation from '#lib/components/ui/pagination/NativeRangeNavigation.svelte';
	import { cardAt, type CatalogRange } from '#lib/search/catalogWindow.ts';
	import { getSearchSession } from '#lib/search/session.svelte.ts';
	import { searchHref, searchPagination, type SearchInput } from '#lib/search/navigation.ts';
	import { browseScrollTop, type BrowseViewport } from '#lib/browsing/viewport.ts';
	import { onMount, onDestroy, tick, untrack, type Snippet } from 'svelte';
	import { nativeFeedbackRange } from '#lib/search/native-panel.ts';
	import {
		filterOptionLabel,
		MANA_COLORS,
		RARITIES,
		CARD_TYPES,
		LEGALITY_FORMATS
	} from '#lib/search/filter-options.ts';
	import type { CardDocument, SearchResult } from '#lib/search/types.ts';

	let {
		controls,
		viewport = null,
		serverInput,
		serverResult = null,
		serverError = null,
		canonicalHref,
		restorationTarget = null,
		routeSelection = null,
		onCloseRouteSelection
	}: {
		controls?: Snippet;
		viewport?: BrowseViewport | null;
		serverInput?: SearchInput;
		serverResult?: SearchResult | null;
		serverError?: string | null;
		canonicalHref?: string;
		restorationTarget?: HTMLElement | null;
		routeSelection?: { key: string; card: CardDocument } | null;
		onCloseRouteSelection?: () => void;
	} = $props();
	const session = getSearchSession();
	let dismissedRouteSelection: string | null = $state(null);
	const selectedCard = $derived(
		session.selectedCard ??
			(routeSelection && routeSelection.key !== dismissedRouteSelection
				? routeSelection.card
				: null)
	);
	$effect(() => {
		if (!routeSelection) dismissedRouteSelection = null;
	});
	const filters = session.filters;
	const catalog = session.catalog;
	let deckDraft = $state(createDeckAdditionDraft());
	let inventoryDraft = $state(createInventoryAdditionDraft());
	let additionAccount = untrack(() => page.data.user?.accountId ?? null);
	let additionPending = false;
	let inspectorPending = false;
	function clearAdditionDrafts() {
		Object.assign(deckDraft, createDeckAdditionDraft());
		Object.assign(inventoryDraft, createInventoryAdditionDraft());
		additionPending = inspectorPending = false;
		session.pending = false;
	}
	function changePending(kind: 'addition' | 'inspector', pending: boolean) {
		if (kind === 'addition') additionPending = pending;
		else inspectorPending = pending;
		session.pending = additionPending || inspectorPending;
	}
	$effect(() => {
		const account = page.data.user?.accountId ?? null;
		const expired = workspaceSavedState.getState() === 'expired';
		const selected = selectedCard;
		untrack(() => {
			if (!selected || !account || account !== additionAccount || expired) clearAdditionDrafts();
			additionAccount = account;
		});
	});
	let mounted = $state(false);
	let windowViewport: Window | null = $state(null);
	const host = $derived(viewport ?? windowViewport);
	const input = $derived(!mounted && serverInput ? serverInput : session.input);
	const colorMatch = $derived(input.filters.colorMatch);
	const colorExpression = $derived(
		colorMatch && (colorMatch.any.length || colorMatch.all.length || colorMatch.not?.length)
			? formatColorExpression(colorMatch, false, language.locale)
			: null
	);
	const compactColorExpression = $derived(
		colorMatch ? formatColorExpression(colorMatch, true, language.locale).visual : ''
	);
	const paging = $derived(input.pagination ?? searchPagination());
	const snapshot = $derived(session.snapshot);
	const total = $derived(!mounted ? (serverResult?.estimatedTotalHits ?? 0) : snapshot.total);
	const matchedPrintingTotal = $derived(
		!mounted ? (serverResult?.matchedPrintingTotal ?? 0) : snapshot.matchedPrintingTotal
	);
	const facets = $derived(!mounted ? (serverResult?.facets ?? null) : snapshot.facets);
	const loading = $derived(mounted ? snapshot.loading : false);
	const error = $derived(mounted ? snapshot.error : serverError);
	const browseMode = $derived(input.query.trim().length < 2);
	const activeFilterCount = $derived(filters.activeCount);
	const hasFilters = $derived(
		mounted
			? filters.hasFilters
			: Boolean(
					input.filters.languages?.length !== 2 ||
					!input.filters.languages?.includes('de') ||
					!input.filters.languages?.includes('en') ||
					input.filters.colorMatch?.any.length ||
					input.filters.colorMatch?.all.length ||
					input.filters.colorMatch?.not?.length ||
					input.filters.rarities?.length ||
					input.filters.types?.length ||
					input.filters.legalities?.length ||
					input.filters.sets?.length ||
					input.filters.colors?.length ||
					input.filters.colorIdentity?.length
				)
	);
	const nativeClearHref = $derived(
		searchHref({
			query: input.query,
			filters: {
				languages: [...DEFAULT_SEARCH_LANGUAGES],
				colorMatch: { field: input.filters.colorMatch?.field ?? 'color', any: [], all: [] }
			},
			pagination: searchPagination(paging.pageSize)
		})
	);
	const pageCards = $derived(
		!mounted ? (serverResult?.hits ?? []) : (snapshot.pages.get(paging.offset) ?? [])
	);
	const href = $derived(canonicalHref && !mounted ? canonicalHref : searchHref(session.input));
	const canonicalURL = $derived(new URL(href, 'https://spellbook.invalid'));
	let searchInput: HTMLInputElement | null = $state(null);
	let resultsElement: HTMLDivElement | null = $state(null);
	let resultsHeading: HTMLHeadingElement | null = $state(null);
	let resultTrigger: HTMLElement | null = $state(null);
	let filtersOpen = $state(false);
	let range: CatalogRange = $state(session.range);
	const warmedImages = new Set<string>();
	const initialPublicationReset = untrack(() => session.snapshot.publicationReset ?? 0);
	let retainedServerPage: SearchResult | null = null;
	let serverPageVersion = $state(0);
	let consumedServerVersion = 0;
	let activatedAddress: string | null = null;
	let restoreTop = $state(0);
	let anchorIndex = $state(0);

	onMount(() => {
		if (serverInput) session.hydrate(serverInput);
		windowViewport = window;
		restoreTop = session.scrollTop;
		anchorIndex = session.pagination.offset;
		session.activate(serverInput ? (serverResult ?? undefined) : undefined);
		retainedServerPage = serverResult;
		serverPageVersion = consumedServerVersion = 1;
		activatedAddress = activationAddress;
		mounted = true;
	});
	onNavigate(({ shallow }) => {
		if (shallow || !host) return;
		session.scrollTop = browseScrollTop(host);
		session.rememberPosition();
	});
	function resetFocus() {
		searchInput?.focus({ preventScroll: true });
	}
	const activationAddress = $derived(
		searchHref({
			...session.input,
			pagination: searchPagination(session.pagination.pageSize, 1)
		})
	);
	$effect(() => {
		if (!mounted || !serverInput || serverResult === retainedServerPage) return;
		const nextInput = serverInput,
			nextResult = serverResult;
		untrack(() => {
			session.retainServerPage(nextInput, nextResult);
			retainedServerPage = nextResult;
			serverPageVersion++;
		});
	});
	$effect(() => {
		if (!mounted) return;
		const address = activationAddress;
		const replacedServerPage = serverPageVersion !== consumedServerVersion;
		const freshSeed =
			replacedServerPage &&
			serverInput &&
			searchHref(serverInput) === untrack(() => searchHref(session.input));
		if (untrack(() => activatedAddress === address) && !freshSeed) return;
		untrack(() => session.pause());
		const timer = setTimeout(
			() =>
				untrack(() => {
					restoreTop = session.scrollTop;
					anchorIndex = session.pagination.offset;
					session.activate(
						serverPageVersion !== consumedServerVersion &&
							serverInput &&
							searchHref(serverInput) === searchHref(session.input)
							? (serverResult ?? undefined)
							: undefined
					);
					if (serverInput && searchHref(serverInput) === searchHref(session.input))
						consumedServerVersion = serverPageVersion;
					activatedAddress = address;
				}),
			150
		);
		return () => clearTimeout(timer);
	});
	$effect(() => {
		if (!mounted || !host) return;
		const targetHost = host;
		const update = () => {
			session.scrollTop = browseScrollTop(targetHost);
		};
		targetHost.addEventListener('scroll', update, { passive: true });
		return () => targetHost.removeEventListener('scroll', update);
	});
	$effect(() => {
		session.focus = resetFocus;
	});
	onDestroy(() => {
		clearAdditionDrafts();
		session.pause();
		if (serverInput) catalog.releaseSeed();
		if (session.focus === resetFocus) session.focus = () => {};
	});
	function handleRange(next: CatalogRange) {
		range = next;
		session.setRange(nativeFeedbackRange(next, session.pagination.offset, !!restorationTarget));
	}
	$effect(() => {
		if (!mounted || selectedCard) return;
		const current = snapshot;
		const windowRange = range;
		const connection = (
			navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }
		).connection;
		if (connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType ?? '')) return;
		const timer = setTimeout(() => {
			for (let step = 0; step < 12; step++) {
				const index =
					windowRange.direction === 1 ? windowRange.end + step : windowRange.start - 1 - step;
				const card = cardAt(current, index, paging.limit);
				const url = card?.image_uri || card?.image_uri_small;
				if (!url || warmedImages.has(url)) continue;
				warmedImages.add(url);
				if (warmedImages.size > 120) warmedImages.delete(warmedImages.values().next().value!);
				if (isCacheableScryfallImageUrl(url)) {
					void cardImageCache.prewarm(url).then((cached) => {
						if (cached) return;
						const image = new Image();
						image.decoding = 'async';
						image.src = url;
					});
				} else {
					const image = new Image();
					image.decoding = 'async';
					image.src = url;
				}
			}
		}, 120);
		return () => clearTimeout(timer);
	});
	function handleSelect(card: CardDocument) {
		if (!snapshot.validated || session.pending) return;
		clearAdditionDrafts();
		resultTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		session.selectedCard = card;
	}
	function handleCloseDetail() {
		if (session.pending) return;
		const id = selectedCard?.id;
		dismissedRouteSelection = routeSelection?.key ?? null;
		session.selectedCard = null;
		clearAdditionDrafts();
		if (routeSelection) onCloseRouteSelection?.();
		void tick().then(() => {
			const target = id
				? resultsElement?.querySelector<HTMLElement>(`[data-card-id="${CSS.escape(id)}"]`)
				: null;
			if (target) target.focus({ preventScroll: true });
			else if (resultTrigger?.isConnected) resultTrigger.focus({ preventScroll: true });
			else resultsHeading?.focus({ preventScroll: true });
		});
	}
</script>

<div class="catalog-workspace">
	<form
		class="search-toolbar flex flex-wrap items-center gap-3 pb-4"
		method="GET"
		action="/mtg/search"
		onsubmit={(event) => {
			if (mounted) {
				event.preventDefault();
				session.submit();
			}
		}}
	>
		<SearchBar
			bind:inputRef={searchInput}
			value={input.query}
			onInput={(value) => session.setQuery(value)}
			name="q"
			submitLabel="Search cards"
			class="search-query min-w-0 flex-1"
		/>
		<input type="hidden" name="pageSize" value={paging.pageSize} />
		<input type="hidden" name="page" value="1" />
		<input type="hidden" name="languages" value="selected" />
		{#if mounted}
			<button
				type="button"
				onclick={() => (filtersOpen = !filtersOpen)}
				aria-expanded={filtersOpen}
				class="btn btn-secondary md:hidden"
			>
				{language.t('ui.Filters')}{activeFilterCount ? ` (${activeFilterCount})` : ''}
			</button>
		{:else}
			<span class="js-only btn btn-secondary pointer-events-none md:hidden" aria-hidden="true">
				{language.t('ui.Filters')}
			</span>
			<details class="no-js-only w-full">
				<summary>{language.t('ui.Filters')}</summary>
				<div class="grid gap-4 sm:grid-cols-4">
					<fieldset>
						<legend>{language.t('ui.Match.colors.by')}</legend>
						<label class="mr-3">
							<input
								type="radio"
								name="colorMode"
								value="color"
								checked={input.filters.colorMatch?.field !== 'identity'}
							/>
							{language.t('ui.Color')}
						</label>
						<label>
							<input
								type="radio"
								name="colorMode"
								value="identity"
								checked={input.filters.colorMatch?.field === 'identity'}
							/>
							{language.t('ui.Identity')}
						</label>
					</fieldset>
					{#each [{ name: 'color', label: language.t('ui.Colors.OR'), options: MANA_COLORS, selected: input.filters.colorMatch?.any }, { name: 'colorAnd', label: language.t('ui.Colors.AND'), options: MANA_COLORS, selected: input.filters.colorMatch?.all }, { name: 'colorNot', label: language.t('ui.Colors.NOT'), options: MANA_COLORS, selected: input.filters.colorMatch?.not }, { name: 'rarity', label: language.t('ui.Rarity'), options: RARITIES, selected: input.filters.rarities }, { name: 'type', label: language.t('ui.Card.type'), options: CARD_TYPES, selected: input.filters.types }, { name: 'legal', label: language.t('ui.Legality'), options: LEGALITY_FORMATS, selected: input.filters.legalities }] as group}
						<fieldset>
							<legend
								title={group.name === 'colorAnd'
									? language.message(
											'A second color filter assigns NOT to remaining colors; Clear filters resets the selection'
										)
									: undefined}
							>
								{group.label}
							</legend>{#each group.options as option}<label class="flex items-center gap-2">
									<input
										type="checkbox"
										name={group.name}
										value={option.id}
										checked={group.selected?.some((value) => value === option.id)}
									/>{filterOptionLabel(option, language.locale)}
								</label>{/each}
						</fieldset>
					{/each}
					<fieldset>
						<legend>{language.t('ui.Language')}</legend>
						<p>{language.t('ui.No.languages.selected.means.all.languages')}</p>
						{#each printingLanguageOptions(language.locale) as printingLanguage}
							<label class="flex items-center gap-2">
								<input
									type="checkbox"
									name="lang"
									value={printingLanguage.id}
									checked={input.filters.languages?.includes(printingLanguage.id)}
								/><span
									class="inline-flex w-5 shrink-0 justify-center text-base leading-none"
									aria-hidden="true"
								>
									{printingLanguage.flag}
								</span>{printingLanguage.label}
							</label>
						{/each}
					</fieldset>
				</div>
				<div class="mt-3 flex flex-wrap items-center gap-2">
					<button class="btn btn-secondary" type="submit">{language.t('ui.Apply.filters')}</button>
					<a class="btn btn-secondary" href={nativeClearHref}>{language.t('ui.Clear.filters')}</a>
				</div>
			</details>
		{/if}
		{@render controls?.()}
	</form>
	<div class="search-content flex items-start gap-4">
		{#if mounted}<div class="search-sidebar shrink-0" class:filters-open={filtersOpen}>
				<SearchFilters {filters} {facets} />
			</div>{:else}<div class="search-sidebar js-only shrink-0" aria-hidden="true"></div>{/if}
		<div bind:this={resultsElement} class="w-full min-w-0 flex-1">
			<h2
				bind:this={resultsHeading}
				tabindex="-1"
				class="search-status flex flex-wrap items-center gap-3 pb-3 text-sm text-text-muted"
				aria-live="polite"
			>
				<span class="font-medium text-foreground">
					{loading && !total
						? language.t('ui.Finding.cards')
						: language.t(`printing.${language.plural(matchedPrintingTotal)}`, {
								count: language.number(matchedPrintingTotal)
							})}
				</span>
				<span>
					{language.t(`unique.${language.plural(total)}`, { count: language.number(total) })}
				</span>
				{#if colorExpression}
					<span
						class="color-expression"
						role="status"
						aria-label={colorMatch?.field === 'identity'
							? language.t('ui.Color.identity.filter.expression')
							: language.t('ui.Color.filter.expression')}
						title={`${colorMatch?.field === 'identity' ? language.t('ui.Color.identity') : language.t('ui.Color')}: ${colorExpression.spoken}`}
					>
						<code class="full-expression" aria-hidden="true">{colorExpression.visual}</code>
						<code class="compact-expression" aria-hidden="true">{compactColorExpression}</code>
						<span class="sr-only">{colorExpression.spoken}</span>
					</span>
				{/if}
				{#if error}<span class="text-error">
						{language.t('ui.Search.unavailable')}
					</span>{#if mounted}<button class="btn btn-ghost" onclick={() => catalog.retry()}>
							{language.t('ui.Retry')}
						</button>{:else}<a {href}>
							{language.t('ui.Retry.search')}
						</a>{/if}{:else if loading && total}<span>{language.t('ui.Loading')}</span>{/if}
			</h2>
			<SearchResults
				{restorationTarget}
				totalCount={total}
				span={snapshot.span}
				onLoadEarlier={() => catalog.loadEarlier()}
				getCard={(index) => cardAt(snapshot, index, paging.limit)}
				cards={pageCards}
				viewport={host}
				anchorIndex={snapshot.anchor ?? anchorIndex}
				native={!mounted}
				canonicalHref={searchHref(input)}
				onRangeChange={handleRange}
				resetKey={snapshot.reset}
				initialScrollTop={snapshot.publicationReset &&
				snapshot.publicationReset !== initialPublicationReset
					? 0
					: restoreTop}
				onScrollPositionChange={(top) => (session.scrollTop = top)}
				onFocusReset={resetFocus}
				{loading}
				error={language.message(error)}
				query={input.query}
				{browseMode}
				onRetry={() => catalog.retry()}
				onClearFilters={() => filters.clear()}
				clearFiltersHref={!mounted ? nativeClearHref : undefined}
				{hasFilters}
				selectedId={selectedCard?.id}
				onSelect={handleSelect}
			/>
			<NativeRangeNavigation state={paging} {total} {canonicalURL} native={!mounted} />
			<div
				hidden
				data-catalog-span-start={snapshot.span?.start}
				data-catalog-span-end={snapshot.span?.end}
				data-catalog-cache-records={snapshot.resources?.records}
				data-catalog-cache-pages={snapshot.resources?.pages}
				data-catalog-requests={snapshot.resources?.physicalRequests}
			></div>
		</div>
	</div>
</div>
{#if selectedCard}
	<CardDetail
		card={selectedCard}
		onClose={handleCloseDetail}
		returnFocus={resultTrigger ?? resultsHeading}
		callerPending={session.pending}
		onPendingChange={(value) => changePending('inspector', value)}
	>
		{#snippet actions(card: CardDocument)}
			<CardBrowsingActions
				{card}
				{deckDraft}
				{inventoryDraft}
				onPendingChange={(value) => changePending('addition', value)}
			/>
		{/snippet}
	</CardDetail>
{/if}

<style>
	.color-expression {
		max-width: 100%;
		padding: 4px 8px;
		border: 1px solid var(--color-border);
		border-radius: 12px;
		background: var(--color-card);
		color: var(--color-text-secondary);
		font-family: var(--font-mono);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-weight: 400;
		overflow-wrap: anywhere;
	}
	.color-expression code {
		font: inherit;
		white-space: normal;
	}
	.compact-expression {
		display: none;
	}

	.search-sidebar {
		width: 260px;
	}
	.search-status {
		min-height: 40px;
		scroll-margin-top: calc(var(--app-header-height, 72px) + 1rem);
	}
	@media (max-width: 767px) {
		.full-expression {
			display: none;
		}
		.compact-expression {
			display: inline;
		}
		.search-content {
			flex-direction: column;
		}
		.search-sidebar {
			display: none;
			width: 100%;
		}
		.search-sidebar.filters-open {
			display: block;
		}
		.search-toolbar :global(.search-query) {
			flex-basis: 100%;
		}
	}
</style>
