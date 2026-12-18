<script lang="ts">
	import { enhance } from '$app/forms';
	import { useLanguage } from '#lib/i18n/context.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import CardDetail from '#lib/components/cards/CardDetail.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Select from '#lib/components/ui/select/Select.svelte';
	import DeckFormError from './DeckFormError.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const inspected = $derived(controller.inspected);
	const inspectedEntry = $derived(controller.inspectedEntry);
</script>

{#if inspected}
	<CardDetail callerPending={controller.busy} card={inspected} onClose={controller.closeInspector}>
		{#snippet actions(printing)}
			{@const owned = controller.inspectorOwned.filter(
				(card) => card.canonicalCardId === printing.oracle_id
			)}
			<div class="inspector-form">
				<p class="muted">
					{#if controller.ownershipLoading}{language.t(
							'ui.Loading.owned.quantities'
						)}{:else if controller.ownershipError}{controller.ownershipError}{:else}
						{owned
							.filter((card) => card.catalogCardId === printing.id)
							.reduce((sum, card) => sum + card.quantity, 0)}
						{language.t('ui.exact')}
						{owned
							.filter((card) => card.catalogCardId !== printing.id)
							.reduce((sum, card) => sum + card.quantity, 0)}
						{language.t('ui.other.printings.owned')}{/if}
				</p>
				{#if controller.inspectorGone}<p role="alert">
						{language.t(
							'ui.This.saved.Deck.entry.was.removed.Your.draft.is.kept.but.cannot.be.submitted'
						)}
					</p>{/if}
				{#if inspectedEntry}
					{@const entryAvailability = controller.availability[inspectedEntry.id]}
					{@const sharedNames =
						entryAvailability?.sharedWith.map((share) => share.deckName).join(', ') ?? ''}
					<p class="muted">
						{controller.data.demoAnalysisUnavailable
							? language.t('ui.Availability.unavailable')
							: language.t('sentence.This.deck.p0.missing.Inventory.is.not.reserved', {
									p0: String(entryAvailability?.missing ?? 0)
								})}
					</p>
					{#if entryAvailability && entryAvailability.conflict > 0}
						<p class="allocation-notice conflict" role="alert">
							{language.t('deck.allocation.conflict', {
								owned: entryAvailability.ownedCanonical.toLocaleString(language.locale),
								needed: entryAvailability.assembledRequired.toLocaleString(language.locale),
								decks: sharedNames
							})}
						</p>
					{:else if entryAvailability && entryAvailability.inOtherDecks > 0}
						<p class="allocation-notice in-other">
							{language.t('deck.allocation.inOtherDecks', { decks: sharedNames })}
						</p>
					{/if}
				{/if}
				<form
					method="POST"
					action={controller.action(controller.inspectedEntryId ? 'changePrinting' : 'addCard')}
					bind:this={controller.inspectorForm}
					use:enhance={controller.save}
					class="form-stack"
				>
					<input type="hidden" name="requestId" value={controller.data.requestId} />
					<input type="hidden" name="deckId" value={controller.selectedDeck?.id} /><input
						type="hidden"
						name="entryId"
						value={controller.inspectedEntryId ?? ''}
					/><input type="hidden" name="catalogCardId" value={printing.id} />
					<label class="label" for="inspect-quantity">{language.t('ui.Quantity')}</label><input
						class="input"
						id="inspect-quantity"
						name="quantity"
						type="number"
						min="1"
						max="10000"
						required
						bind:value={controller.inspectorQuantity}
					/>
					<label class="label" for="inspect-role">{language.t('ui.Section')}</label><Select
						id="inspect-role"
						name="role"
						label={language.t('ui.Section')}
						bind:value={controller.inspectorRole}
						options={controller.roles}
					/>
					<DeckFormError {controller} />
					<p role="status" class="muted">
						{controller.busy
							? 'Saving…'
							: controller.saveError
								? ''
								: (controller.form?.message ?? '')}
					</p>
					<Button
						type="submit"
						variant="default"
						disabled={controller.busy || controller.deletedTarget || controller.inspectorGone}
					>
						{#if !controller.inspectedEntryId}<Plus
								size={16}
								aria-hidden="true"
								class="shrink-0"
							/>{/if}{controller.inspectedEntryId
							? language.t('ui.Save.card')
							: language.t('ui.Add.to.deck')}
					</Button>
				</form>
				{#if inspectedEntry}<form
						method="POST"
						action={controller.action('removeCard')}
						use:enhance={controller.save}
					>
						<input type="hidden" name="requestId" value={controller.data.requestId} />
						<input type="hidden" name="entryId" value={inspectedEntry.id} /><Button
							type="submit"
							variant="destructive"
							disabled={controller.busy || controller.deletedTarget}
						>
							{language.t('ui.Remove.card')}
						</Button>
					</form>
				{/if}
			</div>
		{/snippet}
	</CardDetail>
{/if}

<style>
	.inspector-form {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	.form-stack {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.muted {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
	}
	.allocation-notice {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-weight: 500;
	}
	.allocation-notice.conflict {
		color: var(--color-destructive, var(--color-danger, var(--color-warning)));
	}
	.allocation-notice.in-other {
		color: var(--color-warning);
	}
</style>
