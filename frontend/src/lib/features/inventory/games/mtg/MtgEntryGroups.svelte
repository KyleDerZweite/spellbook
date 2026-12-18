<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import FormDialog from '#lib/components/ui/dialog/FormDialog.svelte';
	import type { InventoryQuery } from '@spellbook/contracts/inventory.ts';
	import type { InventoryController } from '../../controller.svelte.ts';
	import type { MtgFacets, MtgFilters, MtgItem, MtgMeta } from './model.ts';
	let {
		controller,
		entry,
		groups,
		groupIds,
		onClose,
		refresh,
		onCloseAutoFocus
	}: {
		controller: InventoryController<MtgItem, MtgMeta, InventoryQuery, MtgFilters, MtgFacets>;
		entry: MtgItem;
		groups: { id: string; name: string }[];
		groupIds: string[];
		onClose: () => void;
		refresh: () => Promise<void>;
		onCloseAutoFocus: (event: Event) => void;
	} = $props();
	let selected = $state(new Set(untrack(() => groupIds)));
	const mutation = untrack(() =>
		controller.adapter.createGroupMutation({
			account: () => page.data.user?.accountId ?? 'session',
			refresh: () => refresh(),
			onSuccess: () => onClose(),
			language
		})
	);

	function toggle(id: string) {
		const next = new Set(selected);
		if (!next.delete(id)) next.add(id);
		selected = next;
	}
</script>

<FormDialog
	title={language.t('ui.Boxes')}
	description={language.t('message.Boxes.include.all.p0.p1.of.p2.p3.p4.p5', {
		p0: String(entry.quantity),
		p1: String(entry.quantity === 1 ? language.t('unit.copy') : language.t('unit.copies')),
		p2: String(entry.name),
		p3: String(entry.gameMeta.setCode.toUpperCase()),
		p4: String(
			entry.gameMeta.finish === 'foil' ? language.t('notice.Foil') : language.t('notice.Nonfoil')
		),
		p5: String(entry.gameMeta.condition)
	})}
	pending={mutation.pending}
	onCancel={onClose}
	{onCloseAutoFocus}
>
	<form
		method="POST"
		action={controller.actionHref('assignGroups')}
		use:enhance={mutation.submit}
		aria-busy={mutation.pending}
	>
		<input type="hidden" name="requestId" value={controller.data.requestId} />
		<input type="hidden" name="entryId" value={entry.id} />
		{#if groups.length === 0}<p class="text-sm text-text-secondary">
				{language.t('ui.Create.a.box.in.the.Boxes.view.first')}
			</p>{:else}
			<div class="membership-list">
				{#each groups as group (group.id)}<label>
						<input
							type="checkbox"
							name="groupId"
							value={group.id}
							checked={selected.has(group.id)}
							disabled={mutation.pending}
							onchange={() => toggle(group.id)}
						/><span>{group.name}</span>
					</label>{/each}
			</div>
		{/if}
		{#if mutation.error}<p role="alert" class="mt-3 text-sm text-error">
				{language.message(mutation.error)}
			</p>{/if}
		<div class="group-form-actions">
			<button type="button" class="btn btn-secondary" disabled={mutation.pending} onclick={onClose}>
				{language.t('ui.Cancel')}
			</button><button
				type="submit"
				class="btn btn-primary"
				disabled={mutation.pending || groups.length === 0}
			>
				{mutation.pending ? 'Saving...' : language.t('ui.Save.boxes')}
			</button>
		</div>
	</form>
</FormDialog>

<style>
	.membership-list {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.membership-list label {
		display: flex;
		gap: 0.75rem;
		align-items: center;
		min-height: 44px;
		padding: 0.5rem;
		border-radius: 0.375rem;
		cursor: pointer;
	}
	.membership-list label:hover {
		background: var(--color-muted);
	}
	.membership-list input {
		width: 16px;
		height: 16px;
		accent-color: var(--color-text-primary);
		flex-shrink: 0;
	}
	.membership-list span {
		overflow-wrap: anywhere;
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.group-form-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 1.25rem;
	}
</style>
