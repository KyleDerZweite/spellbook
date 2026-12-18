<script lang="ts">
	import { enhance } from '$app/forms';
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import DeckFormError from './DeckFormError.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const detailsDraft = $derived(controller.detailsDraft!);
</script>

<section data-deck-draft-recovery aria-labelledby="draft-recovery-title" class="form-stack">
	<h2 id="draft-recovery-title">{language.t('ui.Recover.your.unsaved.deck.details')}</h2>
	<p>{language.t('ui.Your.draft.is.below.Review.it.before.saving.again')}</p>
	{#if controller.form?.conflict}<p>
			{language.t('ui.Latest.saved.Description')}
			{controller.form.conflict.description}
		</p>{/if}
	<form
		method="POST"
		action={controller.action('updateDeck')}
		use:enhance={controller.save}
		class="form-stack"
	>
		<input type="hidden" name="deckId" value={detailsDraft.deckId} />
		<input type="hidden" name="descriptionRevision" value={detailsDraft.descriptionRevision} />
		{#if detailsDraft.nameBase !== undefined}<input
				type="hidden"
				name="nameBase"
				value={detailsDraft.nameBase}
			/>{/if}
		{#if detailsDraft.formatBase !== undefined}<input
				type="hidden"
				name="formatBase"
				value={detailsDraft.formatBase}
			/>{/if}
		{#if detailsDraft.descriptionBase !== undefined}<input
				type="hidden"
				name="descriptionBase"
				value={detailsDraft.descriptionBase}
			/>{/if}
		<label for="recovery-name">{language.t('ui.Deck.name')}</label><input
			id="recovery-name"
			class="input"
			name="name"
			value={detailsDraft.name}
			required
			maxlength="200"
		/>
		<label for="recovery-format">{language.t('ui.Format')}</label><select
			id="recovery-format"
			class="input"
			name="format"
		>
			{#if !controller.formats.some((format) => format.value === detailsDraft.format)}<option
					selected
					value={detailsDraft.format}
				>
					{detailsDraft.format}
				</option>{/if}
			{#each controller.formats as format}<option
					value={format.value}
					selected={format.value === detailsDraft.format}
				>
					{format.label}
				</option>{/each}
		</select>
		<label for="recovery-description">{language.t('ui.Description')}</label><textarea
			id="recovery-description"
			class="input"
			name="description"
			rows="4"
			maxlength="4000">{detailsDraft.description}</textarea
		>
		<DeckFormError {controller} />
		<Button type="submit" variant="default" disabled={controller.busy || controller.deletedTarget}>
			{language.t('ui.Save.draft')}
		</Button>
		{#if controller.form?.conflict}<Button
				type="submit"
				variant="secondary"
				name="rebaseDescription"
				value={controller.form.conflict.descriptionRevision}
				disabled={controller.busy || controller.deletedTarget}
			>
				{language.t('ui.Use.latest.revision.and.save.my.draft')}
			</Button>{/if}
	</form>
</section>

<style>
	.form-stack {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
</style>
