<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import Plus from '@lucide/svelte/icons/plus';
	import { page } from '$app/state';
	import { untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import FormDialog from '#lib/components/ui/dialog/FormDialog.svelte';
	import type { InventoryQuery } from '@spellbook/contracts/inventory.ts';
	import type { InventoryController } from '../../controller.svelte.ts';
	import type { MtgFacets, MtgFilters, MtgItem, MtgMeta } from './model.ts';
	let {
		controller,
		group = null,
		onClose,
		refresh,
		onCloseAutoFocus
	}: {
		controller: InventoryController<MtgItem, MtgMeta, InventoryQuery, MtgFilters, MtgFacets>;
		group?: { id: string; name: string } | null;
		onClose: () => void;
		refresh: () => Promise<void>;
		onCloseAutoFocus: (event: Event) => void;
	} = $props();
	let name = $state('');
	const mutation = untrack(() =>
		controller.adapter.createGroupMutation({
			account: () => page.data.user?.accountId ?? 'session',
			refresh: () => refresh(),
			onSuccess: () => onClose(),
			language
		})
	);
	const id = $props.id();
	$effect(() => {
		name = group?.name ?? '';
	});
</script>

<FormDialog
	title={group ? language.t('ui.Rename.box') : language.t('ui.New.box')}
	description={language.t('ui.Boxes.organize.your.existing.inventory')}
	pending={mutation.pending}
	onCancel={onClose}
	{onCloseAutoFocus}
>
	<form
		method="POST"
		action={controller.actionHref(group ? 'renameGroup' : 'createGroup')}
		use:enhance={mutation.submit}
		aria-busy={mutation.pending}
		class="group-form"
	>
		<input type="hidden" name="requestId" value={controller.data.requestId} />
		{#if group}<input type="hidden" name="groupId" value={group.id} />{/if}
		<label class="label" for={`${id}-name`}>{language.t('ui.Name')}</label>
		<input
			class="input"
			id={`${id}-name`}
			name="name"
			bind:value={name}
			minlength="1"
			maxlength="128"
			pattern={'.{1,64}'}
			title={language.t('ui.Use.1.to.64.characters')}
			required
			disabled={mutation.pending}
			autocomplete="off"
			aria-describedby={mutation.error ? `${id}-error` : undefined}
		/>
		{#if mutation.error}<p id={`${id}-error`} role="alert" class="text-sm text-error">
				{language.message(mutation.error)}
			</p>{/if}
		<div class="group-form-actions">
			<button type="button" class="btn btn-secondary" disabled={mutation.pending} onclick={onClose}>
				{language.t('ui.Cancel')}
			</button><button type="submit" class="btn btn-primary" disabled={mutation.pending}>
				{#if !group}<Plus size={16} aria-hidden="true" class="shrink-0" />{/if}{mutation.pending
					? 'Saving...'
					: group
						? language.t('ui.Save')
						: language.t('ui.Create.box')}
			</button>
		</div>
	</form>
</FormDialog>

<style>
	.group-form {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.group-form-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
</style>
