<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import Download from '@lucide/svelte/icons/download';
	import LayoutGrid from '@lucide/svelte/icons/layout-grid';
	import List from '@lucide/svelte/icons/list';
	import Search from '@lucide/svelte/icons/search';
	import ActionMenu from '#lib/components/ui/menu/ActionMenu.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import FilterPopover from '#lib/components/ui/popover/FilterPopover.svelte';
	import ColorFilter from '#lib/components/cards/ColorFilter.svelte';
	import type { DeckLibraryPage } from '@spellbook/contracts/deck-library.ts';

	let {
		directoryFormId,
		page,
		current,
		enhanced,
		q,
		view,
		analysisUnavailable,
		selectingForExport,
		selectedFormat = $bindable(''),
		selectedColors = $bindable<string[]>([]),
		selectedSort,
		filterOpen = $bindable(false),
		onFilter,
		onSortBy,
		onViewChange,
		onToggleExport
	}: {
		directoryFormId: string;
		page: DeckLibraryPage;
		current: DeckLibraryPage;
		enhanced: boolean;
		q: string | null;
		view: 'grid' | 'compact';
		analysisUnavailable: boolean;
		selectingForExport: boolean;
		selectedFormat: DeckLibraryPage['query']['format'];
		selectedColors: string[];
		selectedSort: DeckLibraryPage['query']['sort'];
		filterOpen: boolean;
		onFilter: (event: SubmitEvent) => void;
		onSortBy: (sort: DeckLibraryPage['query']['sort']) => void;
		onViewChange: (view: 'grid' | 'compact') => void;
		onToggleExport: () => void;
	} = $props();

	const language = useLanguage();
</script>

{#snippet toolbarMenus()}
	<FilterPopover
		bind:open={filterOpen}
		active={!!selectedFormat || selectedColors.length > 0}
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
			{ label: language.t('ui.Recently.edited'), onSelect: () => void onSortBy('updated:desc') },
			{ label: language.t('ui.Name.A.to.Z'), onSelect: () => void onSortBy('name:asc') },
			{ label: language.t('ui.Name.Z.to.A'), onSelect: () => void onSortBy('name:desc') }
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
		onclick={onToggleExport}
	>
		<Download size={16} aria-hidden="true" class="shrink-0" />{language.t(
			'missingExport.actionShort'
		)}
	</Button>
{/snippet}
{#snippet filterChoices()}
	<div class="format-filter">
		<span class="label" id="deck-color-label">{language.t('ui.Colors')}</span>
		<ColorFilter bind:values={selectedColors} hint />
	</div>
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

<form id={directoryFormId} class="directory-controls" method="GET" onsubmit={onFilter}>
	{#if q}<input type="hidden" name="q" value={q} />{/if}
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
	{#if enhanced}<input type="hidden" name="dirFormat" value={selectedFormat} />
		{#each selectedColors as color (color)}
			<input type="hidden" name="dirColor" value={color} />
		{/each}{/if}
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
			onclick={() => onViewChange('grid')}
		>
			<LayoutGrid size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.Grid')}
		</Button><Button
			variant={view === 'compact' ? 'default' : 'secondary'}
			aria-pressed={view === 'compact'}
			onclick={() => onViewChange('compact')}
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

<style>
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
	@media (max-width: 900px) {
		.directory-search {
			flex-basis: 100%;
		}
		.directory-total {
			margin-left: auto;
		}
	}
</style>
