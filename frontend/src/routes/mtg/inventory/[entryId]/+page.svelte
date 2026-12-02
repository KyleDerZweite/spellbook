<script lang="ts">
	import { demoInventoryOperation, mutateDemoInventory } from '#lib/demo/inventory.ts';
	import { demoSaveError } from '#lib/demo/conflict.ts';
	import { goto } from '$app/navigation';
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
	const relocation = $derived(form?.relocation);
	let pending = $state(false);
	let saveError = $state<ReturnType<typeof demoSaveError>>();
	async function saveDemo(event: SubmitEvent) {
		if (!data.demoSession || !data.user) return;
		event.preventDefault();
		if (pending) return;
		const form = event.currentTarget as HTMLFormElement;
		pending = true;
		saveError = undefined;
		try {
			await mutateDemoInventory(
				data.demoSession,
				demoInventoryOperation(new URL(form.action)),
				new FormData(form),
				data.user.accountId,
				data.demoWriteGeneration
			);
			await goto(data.returnTo, { invalidateAll: true });
		} catch (cause) {
			saveError = demoSaveError(cause);
		} finally {
			pending = false;
		}
	}
</script>

<svelte:head>
	<title>{data.detail?.entry.name ?? 'Inventory'} | Inventory | Spellbook</title>
</svelte:head>
{#if data.detail}<div class="workspace-container">
		<a href={data.returnTo}>{language.t('ui.Back.to.Inventory')}</a>
		<h1>{data.detail.entry.name}</h1>
		<p>
			{data.detail.entry.setCode.toUpperCase()} · {data.detail.entry.finish} · {data.detail.entry
				.condition}
		</p>
		<form
			onsubmit={saveDemo}
			method="POST"
			action={data.returnTo + (data.returnTo.includes('?') ? '&' : '?') + '/updateQuantity'}
		>
			<input type="hidden" name="requestId" value={data.requestIds.notes} />
			<input type="hidden" name="entryId" value={data.detail.entry.id} />
			<input type="hidden" name="notesRevision" value={data.detail.entry.notesRevision} /><input
				type="hidden"
				name="notesOriginal"
				value={data.detail.entry.notes}
			/><input type="hidden" name="quantityBase" value={data.detail.entry.quantity} />
			<label for="entry-quantity">{language.t('ui.Owned.quantity')}</label><input
				class="input"
				id="entry-quantity"
				name="quantity"
				type="number"
				min="1"
				step="1"
				required
				value={data.detail.entry.quantity}
			/>
			<label for="entry-notes">{language.t('ui.Notes')}</label><textarea
				class="input"
				id="entry-notes"
				name="notes"
				maxlength="4000">{data.detail.entry.notes}</textarea
			>
			<button disabled={pending} class="btn btn-primary">{language.t('ui.Save')}</button>
		</form>
		<h2>{language.t('ui.Boxes')}</h2>
		<form
			onsubmit={saveDemo}
			method="POST"
			action={data.returnTo + (data.returnTo.includes('?') ? '&' : '?') + '/assignGroups'}
		>
			<input type="hidden" name="requestId" value={data.requestIds.groups} /><input
				type="hidden"
				name="entryId"
				value={data.detail.entry.id}
			/>
			{#each data.groups as group}<label>
					<input
						type="checkbox"
						name="groupId"
						value={group.id}
						checked={data.detail.memberships.includes(group.id)}
					/>{group.name}
				</label>{/each}
			<button disabled={pending} class="btn btn-primary">{language.t('ui.Save.boxes')}</button>
		</form>
		{#if data.entryAllocations}
			{@const storage = data.entryAllocations}
			<section aria-labelledby="physical-storage">
				<h2 id="physical-storage">{language.t('physicalStorage.title')}</h2>
				<p>{language.t('physicalStorage.help')}</p>
				<p>
					{language.t('physicalStorage.summary', {
						owned: String(storage.ownedQuantity),
						allocated: String(storage.allocatedQuantity),
						unallocated: String(storage.unallocatedQuantity)
					})}
				</p>
				{#if storage.allocations.length}
					<ul>
						{#each storage.allocations as allocation (allocation.boxId)}
							<li>{allocation.boxName}: {allocation.quantity}</li>
						{/each}
					</ul>
				{:else}
					<p>{language.t('physicalStorage.none')}</p>
				{/if}
				{#if data.physicalBoxes.length}
					<form method="POST" action="?/relocate">
						<h3>{language.t('physicalStorage.relocate')}</h3>
						<input
							type="hidden"
							name="requestId"
							value={relocation?.requestId ?? data.requestIds.relocate}
						/>
						<label for="relocate-from">{language.t('physicalStorage.from')}</label>
						<select class="input" id="relocate-from" name="fromBoxId">
							<option value="" selected={!relocation?.fromBoxId}>
								{language.t('physicalStorage.unallocated')} ({storage.unallocatedQuantity})
							</option>
							{#each storage.allocations as allocation (allocation.boxId)}
								<option
									value={allocation.boxId}
									selected={relocation?.fromBoxId === allocation.boxId}
								>
									{allocation.boxName} ({allocation.quantity})
								</option>
							{/each}
						</select>
						<label for="relocate-to">{language.t('physicalStorage.to')}</label>
						<select class="input" id="relocate-to" name="toBoxId">
							<option value="" selected={!relocation?.toBoxId}>
								{language.t('physicalStorage.unallocated')}
							</option>
							{#each data.physicalBoxes as box (box.id)}
								<option value={box.id} selected={relocation?.toBoxId === box.id}>
									{box.name}
								</option>
							{/each}
						</select>
						<label for="relocate-quantity">{language.t('ui.Quantity')}</label>
						<input
							class="input"
							id="relocate-quantity"
							name="quantity"
							type="number"
							min="1"
							max={storage.ownedQuantity}
							step="1"
							required
							value={relocation?.quantity ?? 1}
						/>
						<button class="btn btn-primary">{language.t('physicalStorage.submit')}</button>
						{#if relocation}
							<p role="alert">
								{relocation.error === 'conflict'
									? language.t('physicalStorage.conflict', {
											available: String(relocation.available)
										})
									: language.t(
											relocation.error === 'request'
												? 'physicalStorage.requestConflict'
												: 'physicalStorage.invalid'
										)}
							</p>
						{/if}
					</form>
				{/if}
				<a href="/settings/physical-boxes">{language.t('physicalStorage.manage')}</a>
			</section>
		{/if}
		<h2>{language.t('ui.Remove.this.entry')}</h2>
		<p>
			{language.t(
				'sentence.Remove.all.p0.copies.of.this.printing.finish.and.condition.This.cannot.be.undone',
				{ p0: String(data.detail.entry.quantity) }
			)}
		</p>
		<form
			onsubmit={saveDemo}
			method="POST"
			action={data.returnTo + (data.returnTo.includes('?') ? '&' : '?') + '/remove'}
		>
			<input type="hidden" name="requestId" value={data.requestIds.remove} /><input
				type="hidden"
				name="entryId"
				value={data.detail.entry.id}
			/><input type="hidden" name="expectedQuantity" value={data.detail.entry.quantity} />
			<button disabled={pending} class="btn btn-secondary">
				{language.t('sentence.Remove.all.p0.copies', {
					p0: String(data.detail.entry.quantity)
				})}
			</button>
		</form>
		{#if saveError}<p role="alert">{language.t(saveError)}</p>{/if}
	</div>{/if}
