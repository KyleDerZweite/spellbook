<script lang="ts">
	import { enhance } from '$app/forms';
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import ConfirmationDialog from '#lib/components/ui/dialog/ConfirmationDialog.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const selectedDeck = $derived(controller.selectedDeck);
</script>

{#if selectedDeck}
	{#if controller.data.flow === 'delete'}<section
			class="native-deck-form form-stack"
			aria-labelledby="native-delete-title"
		>
			<h2 id="native-delete-title">{language.t('ui.Delete.deck')}</h2>
			<p>
				{language.t('ui.Delete')}
				{selectedDeck.name}
				{language.t('ui.and.its.card.list.Your.inventory.stays.unchanged')}
			</p>
			<Button
				href={controller.flowHref()}
				variant="secondary"
				disabled={controller.busy || controller.deletedTarget}
			>
				{language.t('ui.Cancel')}
			</Button>
			<form method="POST" action={controller.action('deleteDeck')} use:enhance={controller.save}>
				<input type="hidden" name="deckId" value={selectedDeck.id} /><Button
					type="submit"
					variant="destructive"
					disabled={controller.busy || controller.deletedTarget}
				>
					{language.t('ui.Delete.this.deck')}
				</Button>
			</form>
		</section>{:else}<ConfirmationDialog
			open={controller.deleteOpen}
			title={language.t('ui.Delete.deck')}
			description={language.t(
				'message.Delete.p0.and.its.card.list.Your.inventory.stays.unchanged',
				{ p0: String(selectedDeck.name) }
			)}
			pending={controller.busy}
			error={controller.saveError ||
				(controller.form?.success ? '' : (controller.form?.message ?? ''))}
			onCancel={() => (controller.deleteOpen = false)}
			onCloseAutoFocus={(event) => {
				event.preventDefault();
				controller.actionsTrigger?.focus({ preventScroll: true });
			}}
		>
			<form method="POST" action={controller.action('deleteDeck')} use:enhance={controller.save}>
				<input type="hidden" name="deckId" value={selectedDeck.id} /><Button
					type="submit"
					variant="destructive"
					disabled={controller.busy || controller.deletedTarget}
				>
					{language.t('ui.Delete.this.deck')}
				</Button>
			</form>
		</ConfirmationDialog>{/if}
{/if}

<style>
	.form-stack {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
</style>
