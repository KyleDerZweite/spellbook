<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import type { InventoryQuery } from '@spellbook/contracts/inventory.ts';
	import type { HistoricalHoldingIdentity } from '@spellbook/contracts/inventory-value.ts';
	import { workspaceSavedState } from '#lib/saved-state/workspace.svelte.ts';
	import {
		createDeckAdditionDraft,
		createInventoryAdditionDraft
	} from '#lib/cards/addition-drafts.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import CardDetail from '#lib/components/cards/CardDetail.svelte';
	import CardQuickAdd from '#lib/components/cards/CardQuickAdd.svelte';
	import CardBrowsingActions from '#lib/components/cards/CardBrowsingActions.svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import type { CardDocument } from '#lib/search/types.ts';
	import { storedCardDocument } from '#lib/mtg/stored-card.ts';
	import { mtgFinishLabel } from './format.ts';
	import type { MtgFacets, MtgFilters, MtgItem, MtgMeta } from './model.ts';
	import type { InventoryController } from '../../controller.svelte.ts';

	let {
		controller
	}: {
		controller: InventoryController<MtgItem, MtgMeta, InventoryQuery, MtgFilters, MtgFacets>;
	} = $props();

	let addingPending = $state(false);
	let deckAdditionDraft = $state(createDeckAdditionDraft());
	let inventoryAdditionDraft = $state(createInventoryAdditionDraft());
	let additionAccount = untrack(() => page.data.user?.accountId ?? null);
	function clearAdditionDrafts() {
		Object.assign(deckAdditionDraft, createDeckAdditionDraft());
		Object.assign(inventoryAdditionDraft, createInventoryAdditionDraft());
		addingPending = false;
	}
	$effect(() => {
		const account = page.data.user?.accountId ?? null;
		const state = workspaceSavedState.getState();
		untrack(() => {
			if (account !== additionAccount || !account || state === 'expired') clearAdditionDrafts();
			additionAccount = account;
		});
	});
	$effect(() => {
		const current = controller.inspection;
		if (current) clearAdditionDrafts();
	});
	const inspected = $derived(controller.inspected);
	const inspection = $derived(controller.inspection);
	const card = $derived<CardDocument | null>(
		inspected
			? storedCardDocument({
					catalogCardId: inspected.gameMeta.catalogCardId,
					canonicalCardId: inspected.gameMeta.canonicalCardId,
					name: inspected.name,
					setCode: inspected.gameMeta.setCode,
					imageUri: inspected.imageUri
				})
			: null
	);
	const historyIdentity = $derived<HistoricalHoldingIdentity | undefined>(
		inspected
			? {
					printingId: inspected.gameMeta.catalogCardId,
					finish: inspected.gameMeta.finish as HistoricalHoldingIdentity['finish'],
					condition: inspected.gameMeta.condition as HistoricalHoldingIdentity['condition']
				}
			: undefined
	);
	const finishLabel = (finish: string) => mtgFinishLabel(language, finish);
	function closeInspection() {
		const id = controller.inspection?.entryId ?? null;
		controller.inspection = null;
		clearAdditionDrafts();
		if (id)
			void controller.restoreAnchor(id).then((restored) => {
				if (!restored) return;
				(controller.rowMenuRefs[id] ?? controller.searchInput)?.focus({ preventScroll: true });
			});
	}
</script>

{#if inspection && card}
	<CardDetail
		{card}
		inventoryEntryId={inspection.mode === 'add' ? undefined : inspection.entryId}
		inventoryHistoryIdentity={inspection.mode === 'add' ? undefined : historyIdentity}
		callerPending={controller.pendingId !== null || addingPending}
		onPendingChange={(value) => (addingPending = value)}
		inventoryPriceRefreshKey={`${controller.confirmedInventoryWrite}:${controller.currentWindow.revision}:${inspected?.updatedAt.toISOString() ?? 'missing'}:${controller.targetGone}`}
		returnFocus={inspection.returnFocus}
		actions={inspectionActions}
		onClose={closeInspection}
	/>
	{#snippet inspectionActions(activeCard: CardDocument)}
		<nav aria-label={language.t('ui.Card.task')} class="inspection-tasks">
			<Button
				variant="secondary"
				disabled={controller.pendingId !== null || addingPending}
				onclick={() => {
					if (controller.inspection) controller.inspection.mode = 'details';
				}}
			>
				{language.t('ui.Details')}
			</Button>
			<Button
				variant="secondary"
				disabled={controller.pendingId !== null || addingPending || controller.targetGone}
				onclick={() => {
					if (controller.inspection) controller.inspection.mode = 'edit';
				}}
			>
				{language.t('ui.Edit.owned.entry')}
			</Button>
			<Button
				variant="secondary"
				disabled={controller.pendingId !== null || addingPending}
				onclick={() => {
					if (controller.inspection) controller.inspection.mode = 'add';
				}}
			>
				<Plus size={16} aria-hidden="true" class="shrink-0" />{language.t(
					'ui.Add.another.printing'
				)}
			</Button>
		</nav>
		{#if inspection?.mode === 'add'}
			<CardQuickAdd
				card={activeCard}
				draft={inventoryAdditionDraft}
				actionRole="primary"
				callerPending={controller.pendingId !== null}
				onPendingChange={(value) => (addingPending = value)}
			/>
		{:else if inspection?.mode === 'details'}
			<CardBrowsingActions
				card={activeCard}
				deckDraft={deckAdditionDraft}
				inventoryDraft={inventoryAdditionDraft}
				onPendingChange={(value) => (addingPending = value)}
			/>
		{/if}
		{#if inspection?.mode === 'edit'}{@render editEntryActions(activeCard)}
		{:else if inspection?.mode === 'details'}<p>
				{language.t(
					`inventory.owned.details.${language.plural(inspected?.quantity ?? controller.quantityBase)}`,
					{
						count: language.number(inspected?.quantity ?? controller.quantityBase),
						finish: inspected ? finishLabel(inspected.gameMeta.finish) : '',
						condition: inspected?.gameMeta.condition ?? ''
					}
				)}
			</p>
			{#if controller.notesDraft !== controller.notesOriginal || controller.quantityDraft !== controller.quantityBase}<p>
					{language.t('ui.Unsaved.entry.edits.retained')}
				</p>{/if}{#if inspected?.notes}<p>{inspected.notes}</p>{/if}{/if}
	{/snippet}
	{#snippet editEntryActions(activeCard: CardDocument)}
		{#if controller.targetGone}<p role="alert">
				{language.t('ui.This.entry.was.removed.Your.unsaved.notes.are.retained')}
			</p>
			<label class="label" for="removed-notes">{language.t('ui.Unsaved.Notes')}</label><textarea
				id="removed-notes"
				class="input"
				bind:value={controller.notesDraft}
			></textarea>{:else if inspected && activeCard.id === inspected.gameMeta.catalogCardId}
			<form
				method="POST"
				action={controller.actionHref('updateQuantity')}
				use:enhance={controller.saveEntry}
				class="inspector-form"
			>
				<input type="hidden" name="requestId" value={controller.data.requestId} />
				<input type="hidden" name="notesRevision" value={controller.notesBase} />
				<input type="hidden" name="notesOriginal" value={controller.notesOriginal} /><input
					type="hidden"
					name="quantityBase"
					value={controller.quantityBase}
				/>
				<input type="hidden" name="entryId" value={inspected.id} />
				<p>
					{inspected.gameMeta.setCode.toUpperCase()} · {finishLabel(inspected.gameMeta.finish)} · {inspected
						.gameMeta.condition}
				</p>
				{#if controller.notesConflict}<p role="alert">
						{language.t('ui.Latest.saved.Notes')}
						{controller.notesConflict.notes || '(empty)'}
					</p>
					<button
						type="button"
						class="btn btn-secondary"
						onclick={() => {
							controller.notesBase = controller.notesConflict!.notesRevision;
							controller.notesConflict = null;
						}}
					>
						{language.t('ui.Use.latest.revision.with.my.draft')}
					</button>{/if}
				<label class="label" for="inventory-quantity">
					{language.t('ui.Owned.quantity')}
				</label><input
					class="input"
					id="inventory-quantity"
					name="quantity"
					type="number"
					min="1"
					step="1"
					required
					bind:value={controller.quantityDraft}
					oninput={() => (controller.draftDirty = true)}
				/><label class="label" for="inventory-notes">{language.t('ui.Notes')}</label><textarea
					class="input"
					id="inventory-notes"
					name="notes"
					rows="2"
					bind:value={controller.notesDraft}
					oninput={() => (controller.draftDirty = true)}></textarea><button
					type="submit"
					class="btn btn-primary"
					disabled={controller.pendingId !== null || controller.targetGone}
				>
					{controller.pendingId === inspected.id ? language.t('ui.Saving') : language.t('ui.Save')}
				</button>{#if controller.mutationError}<p class="mutation-error" role="alert">
						{language.message(controller.mutationError)}
					</p>{:else}<p class="text-sm text-text-muted" role="status">
						{controller.status}
					</p>{/if}
			</form>
		{:else}<a
				class="btn btn-secondary"
				href={`/mtg/search?q=${encodeURIComponent(activeCard.name)}`}
			>
				{language.t('ui.Find.this.card.in.Search')}
			</a>{/if}
	{/snippet}
{/if}

<style>
	.inspection-tasks {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	.inspector-form {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.inspector-form > p {
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		color: var(--color-text-secondary);
	}
	.inspector-form .label {
		margin: 0.25rem 0 0;
	}
	.mutation-error {
		color: var(--color-error);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		margin-bottom: 1rem;
	}
</style>
