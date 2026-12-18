<script
	lang="ts"
	generics="TItem extends InventoryItem<TMeta>, TMeta, TQuery extends InventoryQueryBase, TFilters extends InventoryFilterState, TFacets"
>
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import Archive from '@lucide/svelte/icons/archive';
	import Download from '@lucide/svelte/icons/download';
	import FolderPlus from '@lucide/svelte/icons/folder-plus';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import Upload from '@lucide/svelte/icons/upload';
	import SavedStateStatus from '#lib/saved-state/SavedStateStatus.svelte';
	import WorkspaceHeader from '#lib/components/layout/WorkspaceHeader.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import TooltipButton from '#lib/components/ui/tooltip/TooltipButton.svelte';
	import NativeRangeNavigation from '#lib/components/ui/pagination/NativeRangeNavigation.svelte';
	import ActionMenu from '#lib/components/ui/menu/ActionMenu.svelte';
	import { mobileSheet } from '#lib/components/ui/dialog/mobile-sheet.ts';
	import ConfirmationDialog from '#lib/components/ui/dialog/ConfirmationDialog.svelte';
	import GroupDirectory from '#lib/components/inventory/GroupDirectory.svelte';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import { cachedCardImage, cardImageSrc } from '#lib/cards/card-image.ts';
	import { InventoryController } from './controller.svelte.ts';
	import InventoryToolbar from './InventoryToolbar.svelte';
	import VirtualInventoryList from './VirtualInventoryList.svelte';
	import type {
		InventoryFilterState,
		InventoryGameModule,
		InventoryItem,
		InventoryQueryBase,
		InventoryRouteData,
		InventoryRouteForm
	} from './types.ts';

	type Props = {
		data: InventoryRouteData;
		form?: InventoryRouteForm | null;
		module: InventoryGameModule<TItem, TMeta, TQuery, TFilters, TFacets>;
	};

	let { data, form, module }: Props = $props();
	const controller = new InventoryController<TItem, TMeta, TQuery, TFilters, TFacets>({
		data: () => data,
		form: () => form,
		module: () => module,
		language
	});
	onMount(() => controller.mount());

	const FilterControls = $derived(module.components.FilterControls);
	const ActiveFilters = $derived(module.components.ActiveFilters);
	const SortControl = $derived(module.components.SortControl);
	const Columns = $derived(module.components.Columns);
	const NativeFilters = $derived(module.components.NativeFilters);
	const Metadata = $derived(module.components.Metadata);
	const RowBadges = $derived(module.components.RowBadges);
	const SetProgress = $derived(module.components.SetProgress);
	const NotesRecovery = $derived(module.components.NotesRecovery);
	const Detail = $derived(module.components.Detail);
	const ImportDialog = $derived(module.components.ImportDialog);
	const GroupEditor = $derived(module.components.GroupEditor);
	const EntryGroups = $derived(module.components.EntryGroups);
</script>

{#snippet addIcon()}<Plus size={16} aria-hidden="true" class="shrink-0" />{/snippet}

<svelte:head><title>{language.t('ui.Inventory.Spellbook')}</title></svelte:head>

{#if controller.privateCleared}<div class="workspace-container">
		<SavedStateStatus resource={controller.inventorySubscription} />
		<p>{language.t('ui.Sign.in.again.to.load.Inventory')}</p>
	</div>{:else}
	<div
		class="inventory-page workspace-container"
		onfocusin={(event) => controller.revealInventoryFocus(event)}
	>
		<SavedStateStatus resource={controller.inventorySubscription} />
		{#if controller.notesRecovery}<NotesRecovery
				notesRecovery={controller.notesRecovery}
				latestNotes={controller.latestNotes}
				message={controller.form?.message}
				requestId={controller.data.requestId}
			/>{/if}

		{#if controller.currentWindow.query.view === 'groups'}<noscript>
				<section aria-labelledby="native-groups-title">
					<h2 id="native-groups-title">{language.t('ui.Manage.Boxes')}</h2>
					<form method="POST" action={controller.actionHref('createGroup')}>
						<input type="hidden" name="requestId" value={controller.data.requestId} /><label
							for="native-group-name"
						>
							{language.t('ui.New.box.name')}
						</label><input id="native-group-name" name="name" required maxlength="128" /><button
							class="btn btn-primary"
						>
							<Plus size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.Create.box')}
						</button>
					</form>
					{#each controller.currentWindow.groupPage as group}<form
							method="POST"
							action={controller.actionHref('renameGroup')}
						>
							<input type="hidden" name="requestId" value={controller.data.requestId} /><input
								type="hidden"
								name="groupId"
								value={group.id}
							/><label for={`native-group-${group.id}`}>
								{language.t('ui.Rename')}
								{group.name}
							</label><input
								id={`native-group-${group.id}`}
								name="name"
								value={group.name}
								required
								maxlength="128"
							/><button class="btn btn-secondary">{language.t('ui.Save.name')}</button>
						</form>
						<form method="POST" action={controller.actionHref('deleteGroup')}>
							<input type="hidden" name="requestId" value={controller.data.requestId} /><input
								type="hidden"
								name="groupId"
								value={group.id}
							/><label>
								<input type="checkbox" name="confirmDeleteGroup" value="yes" required />
								{language.t('ui.Delete')}
								{group.name}
								{language.t('ui.and.its.memberships.keeping.every.owned.card')}
							</label><button class="btn btn-secondary">{language.t('ui.Delete.box')}</button>
						</form>{/each}
				</section>
			</noscript>{/if}

		<WorkspaceHeader title={language.t('ui.Inventory')}>
			{#snippet metadata()}<p class="inventory-totals">
					<strong>
						{controller.currentWindow.totals.copyCount.toLocaleString(language.locale)}
					</strong>
					{language.t('ui.cards')}
					<span>·</span>
					<strong>
						{controller.currentWindow.totals.canonicalCardCount.toLocaleString(language.locale)}
					</strong>
					{language.t('ui.card.names')} <span>·</span>
					<strong>{controller.currentWindow.totals.setCount}</strong>
					{language.t('ui.sets')}
				</p>{/snippet}
			{#snippet actions()}
				<TooltipButton
					label={language.t('ui.Export.inventory.csv')}
					href={module.routes.exportHref}
					download
				>
					<Download size={18} aria-hidden="true" />
				</TooltipButton>
				{#if controller.hydrated}<TooltipButton
						label={language.t('inventoryImport.open')}
						onclick={() => (controller.importingCsv = true)}
					>
						<Upload size={18} aria-hidden="true" />
					</TooltipButton>{/if}
				{#if controller.groupDirectory}<TooltipButton
						label={language.t('ui.New.box')}
						variant="primary"
						onclick={(event) => controller.editGroup(null, event.currentTarget)}
					>
						<Plus size={18} aria-hidden="true" />
					</TooltipButton>{:else if controller.selectedGroup}<TooltipButton
						label={language.t('ui.Assign.cards')}
						variant="secondary"
						href={controller.viewHref('cards')}
					>
						<FolderPlus size={18} aria-hidden="true" />
					</TooltipButton>{:else}<TooltipButton
						label={language.t('ui.Add.cards')}
						variant="primary"
						href={module.routes.searchHref}
						onclick={(event) => module.openSearch(event)}
					>
						<Plus size={18} aria-hidden="true" />
					</TooltipButton>{/if}{/snippet}
		</WorkspaceHeader>
		<noscript>
			<NativeFilters
				query={controller.currentWindow.query}
				facets={controller.currentWindow.facets}
				filters={controller.filters}
			/>
		</noscript>
		<nav class="inventory-views" aria-label={language.t('ui.Inventory.views')}>
			<a
				href={controller.viewHref('cards')}
				class:active={!(controller.currentWindow.query.view === 'groups')}
				aria-current={!(controller.currentWindow.query.view === 'groups') ? 'page' : undefined}
			>
				{language.t('ui.Cards')}
			</a><a
				bind:this={controller.groupLink}
				href={controller.viewHref('groups')}
				class:active={controller.currentWindow.query.view === 'groups'}
				aria-current={controller.currentWindow.query.view === 'groups' ? 'page' : undefined}
			>
				{language.t('ui.Boxes')}
			</a>
		</nav>
		{#if controller.selectedGroup}<div class="selected-group">
				<a href={controller.viewHref('groups')}>{language.t('ui.All.boxes')}</a><span
					aria-hidden="true"
				>
					/
				</span><strong>{controller.selectedGroup.name}</strong>
				{#if controller.hydrated}
					<Button
						variant="secondary"
						size="sm"
						onclick={(event) =>
							controller.removeGroup(controller.selectedGroup!, event.currentTarget)}
					>
						{language.t('ui.Delete.box')}
					</Button>
				{/if}
			</div>{/if}
		{#if !controller.removeId && (controller.mutationError || controller.form?.message)}<p
				class="mutation-error"
				role="alert"
			>
				{language.message(controller.mutationError || controller.form?.message)}
			</p>{/if}
		{#if controller.groupDirectory}
			{#key controller.browseWindow.queryIdentity}<GroupDirectory
					bind:this={controller.groupList}
					groups={controller.groupDirectoryGroups}
					lazy={controller.hydrated}
					initialIndex={controller.currentWindow.query.offset}
					onRange={(index) => controller.lazyRange(index, index + 1, true)}
					canonicalURL={new URL(controller.effectiveUrl().href)}
					dialogOpen={controller.editingGroup !== null ||
						controller.deletingGroup !== null ||
						controller.importingCsv}
					onRename={(group, trigger) => controller.editGroup(group, trigger)}
					onRemove={(group, trigger) => controller.removeGroup(group, trigger)}
				/>{/key}
		{:else if controller.currentWindow.totals.entryCount === 0}
			<div class="empty-state">
				<Archive size={20} aria-hidden="true" class="text-text-muted" />
				<p>{language.t('ui.No.cards.yet')}</p>
				<a
					bind:this={controller.emptyAction}
					href={module.routes.searchHref}
					onclick={(event) => module.openSearch(event)}
					class="btn btn-secondary"
				>
					<Search size={16} aria-hidden="true" class="shrink-0" />{language.t(
						'ui.Find.your.first.card'
					)}
				</a>
			</div>
		{:else}
			<InventoryToolbar
				bind:search={controller.filters.search}
				bind:input={controller.searchInput}
				bind:toolbar={controller.toolbar}
				bind:height={controller.toolbarHeight}
				entryCount={controller.currentWindow.matching.entryCount}
				copyCount={controller.matchingQuantity}
				onEnter={() =>
					void controller.navigatePage(controller.nativeUrl(controller.requestQuery()))}
			>
				{#snippet filters()}
					<FilterControls
						bind:open={controller.filterOpen}
						filters={controller.filters}
						facets={controller.currentWindow.facets}
						field={controller.filterField}
						onFieldChange={(field) => (controller.filterField = field)}
						onClosed={() => (controller.filterField = 'set')}
						getReturnTarget={() => controller.filterReturnTarget}
						setReturnTarget={(target) => (controller.filterReturnTarget = target)}
					/>
				{/snippet}
				{#snippet sort()}<SortControl filters={controller.filters} />{/snippet}
			</InventoryToolbar>
			{#if controller.hasFilters}
				<ActiveFilters
					filters={controller.filters}
					facets={controller.currentWindow.facets}
					onEdit={(field, event) => controller.editFilter(field, event)}
				/>
			{/if}
			<span class="sr-only" role="status">{controller.status}</span>
			<SetProgress filters={controller.filters} facets={controller.currentWindow.facets} />
			<h2 class="sr-only" bind:this={controller.resultsHeading} tabindex="-1">
				{language.t('ui.Inventory.results')}
			</h2>
			<Columns filters={controller.filters} />
			{#if controller.currentWindow.matching.entryCount === 0}<div class="empty-state">
					<Search size={20} aria-hidden="true" class="text-text-muted" />
					<p>
						{controller.data.selectedGroupId && !controller.hasFilters
							? language.t('ui.No.cards.in.this.box.yet.Assign.cards.from.their.row.menu.in.Cards')
							: language.t('ui.No.cards.match.these.filters')}
					</p>
					{#if controller.hasFilters}<button
							class="btn btn-secondary"
							onclick={controller.clearFilters}
						>
							{language.t('ui.Clear.filters')}
						</button>{/if}
				</div>
			{:else}
				{#snippet entryRow(card: TItem)}
					{@const groupNames = controller.entryGroupNames(card.id)}
					{@const metadata = module.labels.metadata(card)}
					{@const isNew = module.labels.isNew(card, controller.asOf)}
					<div
						class="inventory-row"
						data-inventory-row={card.id}
						class:saving={controller.pendingId === card.id}
					>
						<div class="card-cell">
							<button
								class="card-identity"
								onclick={(event) =>
									controller.openInspection(card.id, 'details', event.currentTarget)}
								aria-label={module.labels.inspect(card)}
								aria-describedby={isNew ? `inventory-new-${card.id}` : undefined}
							>
								<img
									src={cardImageSrc(card.imageUri)}
									{@attach cachedCardImage(card.imageUri)}
									alt=""
									width="40"
									height="56"
									loading="lazy"
								/><span>
									<span class="card-name">
										<strong>{card.name}</strong><RowBadges item={card} asOf={controller.asOf} />
									</span>{#if groupNames}<span class="entry-groups" title={groupNames}>
											{groupNames}
										</span>{/if}{#if card.notes}<span class="entry-notes">{card.notes}</span>{/if}
								</span>
							</button>
							<span class="mobile-metadata">
								<Metadata
									item={card}
									kind="set"
									value={metadata.setCode}
									href={controller.metadataHref('set', metadata.setCode)}
									onFilter={(event, kind, value) => controller.filterMetadata(event, kind, value)}
								/><Metadata
									item={card}
									kind="finish"
									value={metadata.finish}
									href={controller.metadataHref('finish', metadata.finish)}
									onFilter={(event, kind, value) => controller.filterMetadata(event, kind, value)}
								/><Metadata
									item={card}
									kind="condition"
									value={metadata.condition}
									href={controller.metadataHref('condition', metadata.condition)}
									onFilter={(event, kind, value) => controller.filterMetadata(event, kind, value)}
								/>
							</span>
							<noscript>
								<a
									href={`${module.adapter.routePath}/${card.id}${controller.effectiveUrl().search}`}
								>
									{language.t('ui.Details')}
								</a>
							</noscript>
						</div>
						<span class="row-metadata">
							<Metadata
								item={card}
								kind="set"
								value={metadata.setCode}
								href={controller.metadataHref('set', metadata.setCode)}
								onFilter={(event, kind, value) => controller.filterMetadata(event, kind, value)}
							/>
						</span><span class="row-metadata">
							<Metadata
								item={card}
								kind="finish"
								value={metadata.finish}
								href={controller.metadataHref('finish', metadata.finish)}
								onFilter={(event, kind, value) => controller.filterMetadata(event, kind, value)}
							/>
						</span><span class="row-metadata">
							<Metadata
								item={card}
								kind="condition"
								value={metadata.condition}
								href={controller.metadataHref('condition', metadata.condition)}
								onFilter={(event, kind, value) => controller.filterMetadata(event, kind, value)}
							/>
						</span>
						<span
							class="owned-quantity"
							aria-label={language.t(`inventory.owned.${language.plural(card.quantity)}`, {
								count: language.number(card.quantity)
							})}
						>
							{card.quantity}
						</span>
						<ActionMenu
							label={module.labels.actions(card)}
							sheetOnMobile
							iconOnly
							class="entry-menu"
							bind:triggerRef={
								() => controller.rowMenuRefs[card.id] ?? null,
								(ref) => (controller.rowMenuRefs[card.id] = ref)
							}
							onCloseAutoFocus={(event) => {
								if (
									controller.removeId === card.id ||
									controller.inspection?.entryId === card.id ||
									controller.assigningEntryId === card.id
								)
									event.preventDefault();
							}}
							items={[
								{
									label: language.t('ui.Edit'),
									disabled: controller.pendingId !== null,
									onSelect: () =>
										controller.openInspection(
											card.id,
											'edit',
											controller.rowMenuRefs[card.id] ?? controller.searchInput
										)
								},
								{
									label: language.t('ui.Add.another.printing'),
									icon: addIcon,
									disabled: controller.pendingId !== null,
									onSelect: () =>
										controller.openInspection(
											card.id,
											'add',
											controller.rowMenuRefs[card.id] ?? controller.searchInput
										)
								},
								{
									label: language.t('ui.Boxes'),
									disabled: controller.pendingId !== null,
									onSelect: () => controller.assignGroups(card.id)
								},
								{
									label: language.t('ui.Remove'),
									destructive: true,
									disabled: controller.pendingId !== null,
									onSelect: () => controller.openRemoval(card.id)
								}
							]}
						/>
					</div>{/snippet}
				{#if controller.hydrated}{#if controller.visitedSpan.start > 0}<button
							class="btn btn-secondary"
							onclick={() => controller.browseWindow.loadEarlier()}
						>
							{language.t('ui.Load.earlier.entries')}
						</button>{/if}<VirtualInventoryList
						bind:this={controller.virtualList}
						stickyToolbarHeight={mobileSheet.current ? controller.toolbarHeight : 0}
						total={controller.currentWindow.matching.entryCount}
						span={controller.visitedSpan}
						queryKey={controller.browseWindow.queryIdentity}
						version={controller.windowVersion}
						initialIndex={controller.currentWindow.query.offset}
						loadedIndexes={controller.loadedEntries.map((row) => row.index)}
						pinnedIndexes={controller.pins}
						getEntry={(index) => controller.browseWindow.at(index)}
						onRange={(start, end, reveal) => controller.lazyRange(start, end, false, reveal)}
					>
						{#snippet row(entry: TItem)}{@render entryRow(entry)}{/snippet}
					</VirtualInventoryList>{:else}<ul
						class="inventory-list"
						aria-label={language.t('ui.Inventory.entries')}
					>
						{#each controller.nativeCards as card (card.id)}<li>
								{@render entryRow(card)}
							</li>{/each}
					</ul>{/if}
			{/if}
		{/if}
		{#if controller.requestedServerQuery}<p role="status">
				{language.t('ui.Loading.the.selected.inventory.page')}
			</p>{/if}
		<NativeRangeNavigation
			state={controller.browse}
			total={controller.groupDirectory
				? controller.currentWindow.groupCount
				: controller.currentWindow.matching.entryCount}
			canonicalURL={new URL(controller.effectiveUrl().href)}
			native={!controller.hydrated}
		/>
		<div
			hidden
			data-inventory-span-start={controller.metrics.spanStart}
			data-inventory-span-end={controller.metrics.spanEnd}
			data-inventory-cache-pages={controller.metrics.pages}
			data-inventory-cache-entries={controller.metrics.entries}
			data-inventory-contexts={controller.metrics.contexts}
			data-inventory-cache-bytes={controller.metrics.serializedBytes}
			data-inventory-byte-overflow={controller.metrics.byteOverflow}
			data-inventory-metadata-overflow={controller.metrics.metadataOverflow}
			data-inventory-requests={controller.metrics.requests}
			data-inventory-reference-count={Object.keys(controller.rowMenuRefs).length}
			data-inventory-target-count={Object.keys(controller.targetEntries).length}
			data-inventory-pinned-ssr-pages={controller.metrics.pinnedSSRPages}
			data-inventory-pinned-ssr-entries={controller.metrics.pinnedSSREntries}
		></div>
		{#if controller.hydrated && controller.browseWindow.error}<p role="alert">
				{language.message(controller.browseWindow.error)}<Button
					variant="secondary"
					onclick={() =>
						controller.browseWindow.plan(
							controller.virtualList?.anchor().index ?? controller.currentWindow.query.offset,
							(controller.virtualList?.anchor().index ?? controller.currentWindow.query.offset) +
								controller.browse.limit
						)}
				>
					{language.t('ui.Try.again')}
				</Button>
			</p>{/if}
	</div>

	{#if controller.importingCsv}<ImportDialog
			readOnly={controller.adapter.readOnly}
			onClose={() => (controller.importingCsv = false)}
			onImported={() => controller.refreshInventory()}
		/>{/if}
	{#if controller.editingGroup}<GroupEditor
			{controller}
			group={controller.editingGroup.group}
			refresh={() => controller.refreshInventory()}
			onClose={() => (controller.editingGroup = null)}
			onCloseAutoFocus={(event: Event) => controller.returnFromGroup(event)}
		/>{/if}
	{#if controller.assigningEntry}<EntryGroups
			{controller}
			entry={controller.assigningEntry}
			refresh={() => controller.refreshInventory()}
			groups={controller.currentWindow.groups}
			groupIds={controller.membershipsFor(controller.assigningEntry.id)}
			onClose={() => (controller.assigningEntryId = null)}
			onCloseAutoFocus={(event: Event) => controller.returnFromGroup(event)}
		/>{/if}
	<ConfirmationDialog
		open={controller.deletingGroup !== null}
		title={language.t('ui.Delete.this.box')}
		description={language.t(
			'message.Delete.p0.Your.cards.stay.in.inventory.only.this.box.s.assignments.are.removed',
			{ p0: String(controller.deletingGroup?.name ?? '') }
		)}
		pending={controller.groupDeletion.pending}
		error={controller.groupDeletion.error}
		onCancel={() => (controller.deletingGroup = null)}
		onCloseAutoFocus={(event) => controller.returnFromGroup(event)}
	>
		<form
			method="POST"
			action={controller.actionHref('deleteGroup')}
			use:enhance={controller.groupDeletion.submit}
		>
			<input type="hidden" name="requestId" value={controller.data.requestId} />
			<input type="hidden" name="groupId" value={controller.deletingGroup?.id ?? ''} /><button
				class="btn btn-destructive"
				disabled={controller.groupDeletion.pending}
				type="submit"
			>
				{controller.groupDeletion.pending ? language.t('ui.Deleting') : language.t('ui.Delete.box')}
			</button>
		</form>
	</ConfirmationDialog>

	<ConfirmationDialog
		open={controller.removeId !== null}
		title={language.t('ui.Remove.this.entry')}
		description={controller.removing
			? module.components.RemovalDescription(controller.removing)
			: ''}
		pending={controller.pendingId !== null}
		error={language.message(controller.mutationError)}
		onCancel={controller.cancelRemoval}
		onCloseAutoFocus={(event) => controller.returnFromRemoval(event)}
	>
		<form method="POST" action={controller.actionHref('remove')} use:enhance={controller.saveEntry}>
			<input type="hidden" name="requestId" value={controller.data.requestId} />
			<input type="hidden" name="entryId" value={controller.removeId ?? ''} /><input
				type="hidden"
				name="expectedQuantity"
				value={controller.removing?.quantity ?? 0}
			/>
			<button
				class="btn btn-destructive"
				type="submit"
				disabled={controller.pendingId !== null || !controller.removing}
			>
				{controller.pendingId === controller.removeId
					? language.t('ui.Removing')
					: language.t('ui.Remove')}
			</button>
		</form>
	</ConfirmationDialog>

	{#if controller.inspection}<Detail {controller} />{/if}
{/if}

<style>
	.owned-quantity {
		text-align: right;
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.inventory-views {
		display: flex;
		gap: 1.25rem;
		margin-bottom: 0.75rem;
	}
	.inventory-views a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding-inline: 0.125rem;
		text-decoration: none;
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
		font-weight: 500;
		color: var(--color-text-secondary);
		border-bottom: 2px solid transparent;
	}
	.inventory-views a.active {
		color: var(--color-text-primary);
		border-bottom-color: currentColor;
	}
	.selected-group {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin-bottom: 0.75rem;
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.selected-group a {
		color: var(--color-text-secondary);
	}
	.selected-group strong {
		font-weight: 500;
		overflow-wrap: anywhere;
	}
	.entry-groups {
		display: block;
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		max-width: 100%;
		overflow-wrap: anywhere;
	}
	.inventory-totals {
		margin-top: 0.5rem;
		color: var(--color-text-muted);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.inventory-totals strong {
		font-weight: 500;
		color: var(--color-text-secondary);
		font-variant-numeric: tabular-nums;
	}
	.inventory-totals span {
		margin: 0 0.4rem;
		color: var(--color-text-muted);
	}
	.inventory-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 96px 112px 96px 84px 44px;
		gap: 0.75rem;
		align-items: center;
		padding: 0.5rem 0.75rem;
		border-radius: 0.5rem;
		min-height: 72px;
	}
	.inventory-row:hover,
	.inventory-row:focus-within {
		background: var(--color-surface);
	}
	.inventory-row.saving {
		opacity: 0.65;
	}
	.inventory-list {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.card-cell {
		min-width: 0;
	}
	.card-identity {
		display: flex;
		width: 100%;
		align-items: center;
		gap: 0.75rem;
		text-align: left;
		min-width: 0;
		cursor: pointer;
	}
	.card-identity img {
		width: 40px;
		height: 56px;
		flex-shrink: 0;
		border-radius: 3px;
		object-fit: cover;
		background: var(--color-muted);
	}
	.card-identity > span {
		min-width: 0;
	}
	.card-identity strong {
		display: block;
		font-size: var(--text-body-compact);
		font-weight: 500;
		line-height: var(--text-body-compact--line-height);
		overflow-wrap: anywhere;
	}
	.card-identity:hover strong {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.card-name {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.375rem;
	}
	.row-metadata {
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.mobile-metadata {
		display: none;
	}
	.entry-notes {
		display: block;
		max-width: 100%;
		color: var(--color-text-muted);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		margin-top: 0.15rem;
		overflow-wrap: anywhere;
	}
	:global(.entry-menu) {
		width: 44px;
		height: 44px;
		color: var(--color-text-muted);
		justify-self: center;
	}
	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		min-height: 280px;
		text-align: center;
		color: var(--color-text-secondary);
	}
	.mutation-error {
		color: var(--color-error);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		margin-bottom: 1rem;
	}
	@media (max-width: 1100px) {
		.inventory-row {
			grid-template-columns: minmax(0, 1fr) 84px 44px;
			gap: 0.5rem;
		}
		.row-metadata {
			display: none;
		}
		.mobile-metadata {
			display: flex;
			flex-wrap: wrap;
			gap: 0.25rem;
			color: var(--color-text-muted);
			font-size: var(--text-meta);
			line-height: var(--text-meta--line-height);
			margin-top: 0.25rem;
			padding-left: calc(40px + 0.75rem);
		}
	}
	@media (max-width: 560px) {
		.inventory-totals {
			font-size: var(--text-meta);
			line-height: var(--text-meta--line-height);
		}
		.inventory-totals span {
			margin: 0 0.25rem;
		}
		.inventory-row {
			grid-template-columns: minmax(0, 1fr) 84px;
			padding: 0.5rem 0;
			gap: 0 0.5rem;
		}
		.card-cell {
			grid-column: 1;
			grid-row: 1 / 3;
		}
		.card-identity {
			gap: 0.5rem;
		}
		.card-identity strong {
			font-size: var(--text-body-compact);
			line-height: var(--text-body-compact--line-height);
		}
		.mobile-metadata {
			font-size: var(--text-meta);
			line-height: var(--text-meta--line-height);
			padding-left: calc(40px + 0.625rem);
		}
		.owned-quantity {
			grid-column: 2;
			grid-row: 1;
		}
		:global(.entry-menu) {
			grid-column: 2;
			grid-row: 2;
			justify-self: end;
		}
	}
	@media (max-width: 360px) {
	}
</style>
