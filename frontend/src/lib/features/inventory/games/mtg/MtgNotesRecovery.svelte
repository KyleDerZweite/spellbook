<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { inventoryAction, effectiveInventoryUrl } from '#lib/mtg/inventory-action.ts';
	import { page } from '$app/state';

	let {
		notesRecovery,
		latestNotes,
		message,
		requestId
	}: {
		notesRecovery: {
			entryId: string;
			notes: string;
			notesRevision: string;
			quantity: number;
			requestId: string;
			quantityBase: number;
			notesOriginal: string;
		};
		latestNotes?: { entryId: string; notes: string; notesRevision: string };
		message?: string;
		requestId: string;
	} = $props();
	const currentUrl = $derived(effectiveInventoryUrl(page));
</script>

<section aria-labelledby="notes-recovery-title" class="inspector-form">
	<h2 id="notes-recovery-title">{language.t('ui.Your.unsaved.Notes')}</h2>
	<p role="alert">{language.message(message)}</p>
	{#if latestNotes}<p>
			{language.t('ui.Latest.saved.Notes')}
			{latestNotes.notes || '(empty)'}
		</p>{/if}
	<form method="POST" action={inventoryAction('updateQuantity', currentUrl)}>
		<input type="hidden" name="entryId" value={notesRecovery.entryId} />
		<input type="hidden" name="requestId" value={notesRecovery.requestId} />
		<input type="hidden" name="rebaseRequestId" value={requestId} />
		<input type="hidden" name="notesRevision" value={notesRecovery.notesRevision} /><input
			type="hidden"
			name="notesOriginal"
			value={notesRecovery.notesOriginal}
		/><input type="hidden" name="quantityBase" value={notesRecovery.quantityBase} />
		<label for="recovered-quantity">{language.t('ui.Owned.quantity')}</label><input
			id="recovered-quantity"
			name="quantity"
			type="number"
			min="1"
			step="1"
			value={notesRecovery.quantity}
		/>
		<label for="recovered-notes">{language.t('ui.Notes.draft')}</label><textarea
			id="recovered-notes"
			name="notes">{notesRecovery.notes}</textarea
		>
		{#if latestNotes}<button
				class="btn btn-primary"
				name="rebaseNotesRevision"
				value={latestNotes.notesRevision}
			>
				{language.t('ui.Save.my.draft.against.the.latest.revision')}
			</button>{:else}<button class="btn btn-primary">{language.t('ui.Retry.Save')}</button>{/if}
	</form>
</section>

<style>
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
</style>
