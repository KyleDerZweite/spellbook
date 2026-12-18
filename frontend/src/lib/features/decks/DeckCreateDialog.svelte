<script lang="ts">
	import { enhance } from '$app/forms';
	import { useLanguage } from '#lib/i18n/context.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Select from '#lib/components/ui/select/Select.svelte';
	import DeckDialog from '#lib/components/decks/DeckDialog.svelte';
	import DeckFormError from './DeckFormError.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
</script>

<DeckDialog
	title={language.t('ui.Create.a.deck')}
	description={language.t('ui.Name.the.deck.and.choose.its.format')}
	native={controller.data.flow === 'create'}
	pending={controller.busy}
	cancelHref={controller.flowHref()}
	returnFocus={controller.selectedDeck ? controller.actionsTrigger : controller.createTrigger}
	bind:open={controller.createOpen}
>
	<form
		method="POST"
		action={controller.action('createDeck')}
		use:enhance={controller.save}
		class="form-stack"
	>
		<input type="hidden" name="requestId" value={controller.data.requestId} />
		<label class="label" for="new-name">{language.t('ui.Deck.name')}</label><input
			id="new-name"
			name="name"
			class="input"
			required
			maxlength="200"
			placeholder={language.t('ui.My.next.deck')}
			bind:value={controller.createName}
		/>
		<label class="label" for="new-format">{language.t('ui.Format')}</label><Select
			native={controller.data.flow === 'create'}
			id="new-format"
			name="format"
			label={language.t('ui.Deck.format')}
			bind:value={controller.createFormat}
			options={controller.formats}
		/>
		<label class="label" for="new-description">{language.t('ui.Description')}</label><textarea
			id="new-description"
			name="description"
			class="input"
			rows="3"
			maxlength="4000"
			bind:value={controller.createDescription}></textarea>
		<label class="checkbox-field" for="new-assembled">
			<input
				id="new-assembled"
				type="checkbox"
				name="assembled"
				value="true"
				bind:checked={controller.createAssembled}
			/>
			<span>
				<strong>{language.t('deck.assembled.toggle.label')}</strong>
				<small class="muted">{language.t('deck.assembled.toggle.help')}</small>
			</span>
		</label>
		<DeckFormError {controller} />
		{#if !controller.saveError && controller.form?.message}<p role="status" class="muted">
				{language.message(controller.form.message)}
			</p>{/if}
		<Button type="submit" variant="default" disabled={controller.busy || controller.deletedTarget}>
			<Plus size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.Create.deck')}
		</Button>
	</form>
</DeckDialog>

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
	.checkbox-field {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
		font-weight: 500;
		cursor: pointer;
	}
	.checkbox-field span {
		display: flex;
		flex-direction: column;
		gap: 0.125rem;
	}
</style>
