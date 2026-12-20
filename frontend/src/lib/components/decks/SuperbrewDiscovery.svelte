<script lang="ts">
	import type { SubmitFunction } from '$app/forms';
	import { goto } from '$app/navigation';
	import type {
		DeckDiscoveryInventoryMode,
		DeckDiscoveryResponse,
		DeckDiscoverySort
	} from '@spellbook/contracts/reference-decks.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import {
		discoveryHref,
		hasActiveDiscoveryFilters,
		type DiscoveryUrlState
	} from '#lib/decks/discovery-query.ts';
	import { useLanguage } from '#lib/i18n/context.ts';
	import SuperbrewDiscoveryFilters from '#lib/features/decks/SuperbrewDiscoveryFilters.svelte';
	import ActiveFilterChips, {
		type ActiveFilterChip
	} from '#lib/components/ui/ActiveFilterChips.svelte';
	import { filterOptionLabel, MANA_COLORS } from '#lib/search/filter-options.ts';
	import SuperbrewDiscoveryCard from '#lib/features/decks/SuperbrewDiscoveryCard.svelte';
	import SuperbrewDiscoveryPagination from '#lib/features/decks/SuperbrewDiscoveryPagination.svelte';
	import { formatValueEUR } from '#lib/valuation/money.ts';
	import {
		discoveryFormatLabel,
		discoveryPagination,
		parseDiscoveryBudget,
		parseDiscoveryMinOwnership
	} from '#lib/features/decks/superbrew-discovery-model.ts';

	const language = useLanguage();

	let {
		discovery,
		state: urlState,
		demo = false,
		readError = ''
	}: {
		discovery: DeckDiscoveryResponse | null;
		state: DiscoveryUrlState;
		readError?: string;
		demo?: boolean;
	} = $props();

	let searchQuery = $state('');
	let selectedColors = $state<string[]>([]);
	let selectedFormat = $state('');
	let budgetInput = $state('');
	let minOwnershipInput = $state('');
	let selectedSort = $state<DeckDiscoverySort>('missing_cost:asc');
	let inventoryMode = $state<DeckDiscoveryInventoryMode>('all');
	let copyingDeckId = $state<string | null>(null);
	let copyError = $state('');

	$effect(() => {
		// While the user is typing, keep their newer local text instead of
		// overwriting it with the URL state echoed back by the navigation.
		const focusedId = document.activeElement?.id;
		if (focusedId !== 'disc-q') searchQuery = urlState.query;
		selectedColors = [...urlState.colors];
		selectedFormat = urlState.format;
		if (focusedId !== 'disc-budget')
			budgetInput = urlState.maxMissingCost === null ? '' : String(urlState.maxMissingCost);
		minOwnershipInput = urlState.minOwnership === null ? '' : String(urlState.minOwnership);
		selectedSort = urlState.sort;
		inventoryMode = urlState.inventoryMode;
	});

	const availableFormats = $derived(
		discovery?.availableFormats ?? [
			'standard',
			'pioneer',
			'modern',
			'legacy',
			'vintage',
			'commander',
			'pauper',
			'brawl'
		]
	);

	const activeFilters = $derived(hasActiveDiscoveryFilters(urlState));
	const total = $derived(discovery?.total ?? 0);
	const pagination = $derived(discoveryPagination(total, urlState.page));
	const assembledDeckCount = $derived(discovery?.assembledDeckCount ?? 0);
	const indexEmpty = $derived(
		!readError &&
			discovery !== null &&
			discovery.total === 0 &&
			!activeFilters &&
			discovery.sources.every((source) => source.deckCount === 0)
	);

	const discoveryChips = $derived.by<ActiveFilterChip[]>(() => [
		...(urlState.format ? [{ key: 'format', label: discoveryFormatLabel(urlState.format) }] : []),
		...urlState.colors.map((code) => {
			const mana = MANA_COLORS.find((color) => color.id === code);
			return {
				key: `color:${code}`,
				label: mana ? filterOptionLabel(mana, language.locale) : code,
				color: code
			};
		}),
		...(urlState.query ? [{ key: 'query', label: urlState.query }] : []),
		...(urlState.maxMissingCost !== null
			? [
					{
						key: 'budget',
						label: `${language.t('deckDiscovery.budgetLabel')}: ${formatValueEUR(String(urlState.maxMissingCost), language.locale)}`
					}
				]
			: []),
		...(urlState.minOwnership !== null && urlState.minOwnership > 0
			? [
					{
						key: 'minOwnership',
						label: language.t('deckDiscovery.minOwnershipAtLeast', {
							percent: language.number(urlState.minOwnership)
						})
					}
				]
			: []),
		...(urlState.inventoryMode === 'free'
			? [{ key: 'mode', label: language.t('deckDiscovery.inventoryMode.free') }]
			: [])
	]);
	function removeDiscoveryChip(key: string) {
		const overrides: Partial<DiscoveryUrlState> =
			key === 'format'
				? { format: '' }
				: key === 'query'
					? { query: '' }
					: key === 'budget'
						? { maxMissingCost: null }
						: key === 'minOwnership'
							? { minOwnership: null }
							: key === 'mode'
								? { inventoryMode: 'all' }
								: key.startsWith('color:')
									? { colors: urlState.colors.filter((code) => code !== key.slice(6)) }
									: {};
		void goto(discoveryHref({ ...overrides, page: 1 }));
	}
	function parseBudget(): number | null {
		return parseDiscoveryBudget(budgetInput);
	}

	function parseMinOwnership(): number | null {
		return parseDiscoveryMinOwnership(minOwnershipInput);
	}

	function navigateFilters(overrides: Partial<DiscoveryUrlState> = {}) {
		const next: Partial<DiscoveryUrlState> = {
			colors: selectedColors,
			format: selectedFormat as DiscoveryUrlState['format'],
			source: urlState.source,
			query: searchQuery.trim(),
			maxMissingCost: parseBudget(),
			minOwnership: parseMinOwnership(),
			inventoryMode,
			sort: selectedSort,
			page: 1,
			...overrides
		};
		goto(discoveryHref(next));
	}

	function handleFilterSubmit(event: SubmitEvent) {
		event.preventDefault();
		navigateFilters({ page: 1 });
	}

	function enhanceCopy(deckId: string): SubmitFunction {
		return () => {
			copyingDeckId = deckId;
			copyError = '';
			return async ({ result, update }) => {
				if (result.type === 'failure') {
					copyingDeckId = null;
					const message =
						typeof result.data?.message === 'string'
							? result.data.message
							: language.t('deckDiscovery.copyFailed');
					copyError = message;
					return;
				}
				if (result.type === 'error') {
					copyingDeckId = null;
					copyError = language.t('deckDiscovery.copyFailed');
					return;
				}
				await update();
				copyingDeckId = null;
			};
		};
	}
</script>

<section class="superbrew-discovery" aria-labelledby="superbrew-discovery-title">
	<header class="discovery-intro">
		<div>
			<h2 id="superbrew-discovery-title" class="discovery-heading">
				{language.t('deckDiscovery.title')}
			</h2>
			<p class="discovery-subtitle">{language.t('deckDiscovery.subtitle')}</p>
		</div>
		{#if discovery && !readError}
			<p class="discovery-count" role="status">
				{language.t(`deckDiscovery.resultCount.${language.plural(total)}`, {
					count: language.number(total)
				})}
			</p>
		{/if}
	</header>

	<SuperbrewDiscoveryFilters
		{urlState}
		{availableFormats}
		{activeFilters}
		bind:searchQuery
		bind:selectedColors
		bind:selectedFormat
		bind:budgetInput
		bind:minOwnershipInput
		bind:selectedSort
		bind:inventoryMode
		onFilterSubmit={handleFilterSubmit}
		onNavigateFilters={navigateFilters}
	/>
	<ActiveFilterChips
		chips={discoveryChips}
		onRemove={removeDiscoveryChip}
		onClear={() => goto(discoveryHref({}))}
	/>

	{#if inventoryMode === 'free' && assembledDeckCount > 0}
		<p class="discovery-hint">
			{language.t(
				`deckDiscovery.inventoryMode.assembledHint.${language.plural(assembledDeckCount)}`,
				{ count: language.number(assembledDeckCount) }
			)}
		</p>
	{/if}

	{#if copyError}
		<p class="discovery-alert" role="alert">{copyError}</p>
	{/if}

	{#if readError}
		<p class="discovery-alert" role="alert">{language.t('deckDiscovery.readError')}</p>
	{:else if discovery && !discovery.valuationAvailable}
		<p class="discovery-warning" role="status">
			{language.t('deckDiscovery.valuationUnavailable')}
		</p>
	{/if}

	{#if !readError && discovery}
		{#if discovery.decks.length === 0}
			<div class="discovery-empty">
				<p>
					{indexEmpty
						? language.t('deckDiscovery.emptyIndex')
						: language.t('deckDiscovery.emptyFiltered')}
				</p>
				{#if activeFilters}
					<Button href={discoveryHref({})} variant="secondary">
						{language.t('deckDiscovery.clearFilters')}
					</Button>
				{/if}
			</div>
		{:else}
			<ul class="discovery-grid">
				{#each discovery.decks as deck (deck.id)}
					<SuperbrewDiscoveryCard {deck} {demo} {copyingDeckId} {enhanceCopy} />
				{/each}
			</ul>

			<SuperbrewDiscoveryPagination
				{urlState}
				totalPages={pagination.totalPages}
				currentPage={pagination.currentPage}
			/>
		{/if}
	{/if}
</section>

<style>
	.superbrew-discovery {
		display: flex;
		flex-direction: column;
		gap: var(--space-section, 1.5rem);
	}
	.discovery-intro {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-control-gap, 0.5rem) var(--space-page-margin, 1rem);
	}
	.discovery-heading {
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-section-title);
		line-height: var(--text-section-title--line-height);
		font-weight: 400;
		margin: 0;
	}
	.discovery-subtitle {
		margin: 0.25rem 0 0;
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		color: var(--color-text-secondary);
	}
	.discovery-count {
		margin: 0;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
		font-variant-numeric: tabular-nums;
	}
	.discovery-hint {
		margin: -0.75rem 0 0;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
	}
	.discovery-alert,
	.discovery-warning {
		margin: 0;
		padding: var(--space-toolbar-group, 0.75rem) var(--space-page-margin, 1rem);
		border-radius: 0.5rem;
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.discovery-alert {
		background: color-mix(in srgb, var(--color-destructive) 12%, transparent);
		border: 1px solid color-mix(in srgb, var(--color-destructive) 35%, transparent);
	}
	.discovery-warning {
		background: color-mix(in srgb, var(--color-warning) 12%, transparent);
		border: 1px solid color-mix(in srgb, var(--color-warning) 35%, transparent);
		color: var(--color-warning);
	}
	.discovery-empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-page-margin, 1rem);
		padding: var(--space-section-lg, 2rem) var(--space-page-margin, 1rem);
		text-align: center;
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
	}
	.discovery-grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(19.5rem, 1fr));
		gap: var(--space-page-margin, 1rem);
	}
</style>
