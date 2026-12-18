<script lang="ts">
	import { enhance } from '$app/forms';
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Select from '#lib/components/ui/select/Select.svelte';
	import DeckDialog from '#lib/components/decks/DeckDialog.svelte';
	import DeckFormError from './DeckFormError.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const selectedDeck = $derived(controller.selectedDeck);
</script>

{#if selectedDeck}
	<DeckDialog
		title={language.t('ui.Deck.details')}
		native={controller.data.flow === 'edit'}
		pending={controller.busy}
		cancelHref={controller.flowHref()}
		description={language.t('ui.Update.the.name.format.or.notes.for.this.deck')}
		returnFocus={controller.actionsTrigger}
		bind:open={controller.editOpen}
	>
		{#key selectedDeck.id}<form
				method="POST"
				action={controller.action('updateDeck')}
				use:enhance={controller.save}
				class="form-stack"
			>
				<input type="hidden" name="requestId" value={controller.data.requestId} />
				<input type="hidden" name="deckId" value={selectedDeck.id} />
				<input
					type="hidden"
					name="descriptionRevision"
					value={controller.descriptionBaseRevision}
				/>
				<input type="hidden" name="nameBase" value={controller.nameBase} /><input
					type="hidden"
					name="formatBase"
					value={controller.formatBase}
				/><input type="hidden" name="descriptionBase" value={controller.descriptionBase} /><label
					class="label"
					for="edit-name"
				>
					{language.t('ui.Deck.name')}
				</label><input
					id="edit-name"
					class="input"
					name="name"
					bind:value={controller.nameDraft}
					required
					maxlength="200"
				/>
				<label class="label" for="edit-format">{language.t('ui.Format')}</label><Select
					native={controller.data.flow === 'edit'}
					id="edit-format"
					name="format"
					label={language.t('ui.Deck.format')}
					bind:value={controller.formatDraft}
					options={controller.formats}
				/>
				<label class="label" for="edit-description">
					{language.t('ui.Description')}
				</label><textarea
					id="edit-description"
					class="input"
					name="description"
					rows="3"
					maxlength="4000"
					bind:value={controller.descriptionDraft}></textarea>
				{#if controller.form?.conflict}<div role="alert">
						<p>{controller.form.conflict.description}</p>
						<Button
							type={controller.data.flow === 'edit' ? 'submit' : 'button'}
							name={controller.data.flow === 'edit' ? 'rebaseDescription' : undefined}
							value={controller.data.flow === 'edit'
								? controller.form.conflict.descriptionRevision
								: undefined}
							variant="secondary"
							onclick={() => {
								controller.descriptionBaseRevision = controller.form!.conflict!.descriptionRevision;
							}}
						>
							{language.t('ui.Use.latest.revision.and.keep.my.draft')}
						</Button>
					</div>{/if}
				<DeckFormError {controller} />
				{#if !controller.saveError && controller.form?.message}<p role="status" class="muted">
						{language.message(controller.form.message)}
					</p>{/if}<Button
					type="submit"
					variant="default"
					disabled={controller.busy || controller.deletedTarget}
				>
					{language.t('ui.Save.details')}
				</Button>
			</form>{/key}
	</DeckDialog>
{/if}

<style>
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
</style>
