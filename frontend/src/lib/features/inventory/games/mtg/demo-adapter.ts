import { goto, invalidate } from '$app/navigation';
import { page } from '$app/state';
import type { SubmitFunction } from '$app/forms';
import type {
	InventoryEntry,
	InventoryLocation,
	InventoryQuery
} from '@spellbook/contracts/inventory.ts';
import {
	demoInventoryEntries,
	demoInventoryEntry,
	demoInventoryOperation,
	demoInventoryPage,
	mutateDemoInventory,
	readDemoInventory
} from '#lib/demo/inventory.ts';
import { demoSaveError } from '#lib/demo/conflict.ts';
import { inventoryAction } from '#lib/mtg/inventory-action.ts';
import { GroupMutationHandle } from '../../group-mutation.svelte.ts';
import type {
	InventoryAdapterRuntime,
	InventoryDataAdapter,
	InventoryDetailResponse,
	InventoryEntrySubmitHost,
	InventoryGroupMutationContext,
	InventoryGroupMutationHandle,
	InventoryRevisionChanged
} from '../../types.ts';
import { createMtgLiveAdapter } from './live-adapter.ts';
import {
	mtgItem,
	mtgPage,
	type MtgFacets,
	type MtgItem,
	type MtgMeta,
	type RawMtgPage
} from './model.ts';

const MTG_ROUTE = '/mtg/inventory';

/** Demo storage is isolated behind this adapter; shared UI never branches on demo mode. */
export function createMtgDemoAdapter(): InventoryDataAdapter<
	MtgItem,
	MtgMeta,
	InventoryQuery,
	MtgFacets
> {
	const live = createMtgLiveAdapter();
	const adapter: InventoryDataAdapter<MtgItem, MtgMeta, InventoryQuery, MtgFacets> = {
		readOnly: true,
		routePath: MTG_ROUTE,
		toPage: (value) => mtgPage(value as RawMtgPage),
		toItem: (entry) => mtgItem(entry as InventoryEntry),
		async fetchPage(query, revision, signal, runtime) {
			const session = page.data.demoSession;
			const local = session ? await readDemoInventory(session) : undefined;
			if (!local) return live.fetchPage(query, revision, signal, runtime);
			if (revision !== undefined && revision !== local.revision)
				return { kind: 'RevisionChanged', revision: local.revision };
			return mtgPage(demoInventoryPage(local, query));
		},
		async fetchLocation(query, entryId, revision, signal, runtime) {
			const session = page.data.demoSession;
			const local = session ? await readDemoInventory(session) : undefined;
			if (!local) return live.fetchLocation(query, entryId, revision, signal, runtime);
			if (revision !== local.revision)
				return { kind: 'RevisionChanged', revision: local.revision } as InventoryRevisionChanged;
			const index = demoInventoryEntries(local, query).findIndex(({ id }) => id === entryId);
			return { kind: 'Location', revision, index: index < 0 ? null : index } as InventoryLocation;
		},
		async fetchEntry(id): Promise<InventoryDetailResponse<MtgItem>> {
			const session = page.data.demoSession;
			const local = session ? await readDemoInventory(session) : undefined;
			if (!local) return live.fetchEntry(id);
			const detail = demoInventoryEntry(local, id);
			return {
				status: detail ? 200 : 404,
				ok: Boolean(detail),
				json: async () => ({ entry: mtgItem(detail!.entry) })
			};
		},
		actionHref: (name, current) => inventoryAction(name, current),
		async invalidateSource() {
			await invalidate('demo:inventory');
		},
		createEntrySubmit(host: InventoryEntrySubmitHost<MtgItem, MtgMeta>): SubmitFunction {
			const liveSubmit = live.createEntrySubmit(host);
			return (args) => {
				const { formData, action, cancel } = args;
				if (host.pendingId) {
					cancel();
					return;
				}
				const session = page.data.demoSession;
				const account = host.account();
				if (!session || !account) return liveSubmit(args);
				cancel();
				const id = String(formData.get('entryId') ?? '');
				const operation = demoInventoryOperation(action);
				host.setPendingId(id);
				host.setMutationError('');
				void (async () => {
					try {
						await mutateDemoInventory(
							session,
							operation,
							formData,
							account,
							page.data.demoWriteGeneration
						);
						if (page.data.demoSession !== session) return;
						if (operation === 'remove') host.setRemoveId(null);
						else if (host.inspectionEntryId() === id) {
							const local = await readDemoInventory(session);
							const entry = local && demoInventoryEntry(local, id)?.entry;
							if (entry) host.onEntrySaved(mtgItem(entry));
						}
						await host.refreshInventory(account);
						host.setStatus(
							host.language.t(operation === 'remove' ? 'message.p0.removed' : 'message.p0.saved', {
								p0: host.language.t('ui.Entry')
							})
						);
					} catch (cause) {
						host.setMutationError(host.language.t(demoSaveError(cause)));
					} finally {
						host.setPendingId(null);
					}
				})();
				return;
			};
		},
		clearPendingRequests() {
			live.clearPendingRequests();
		},
		createGroupMutation(context: InventoryGroupMutationContext): InventoryGroupMutationHandle {
			const handle = new GroupMutationHandle();
			const liveHandle = live.createGroupMutation(context);
			handle.submit = (args) => {
				const { cancel, action, formData } = args;
				if (handle.pending) {
					cancel();
					return;
				}
				const session = page.data.demoSession;
				if (!session) return liveHandle.submit(args);
				cancel();
				const account = context.account();
				handle.pending = true;
				handle.error = '';
				void (async () => {
					try {
						const operation = demoInventoryOperation(action);
						await mutateDemoInventory(
							session,
							operation,
							formData,
							account,
							page.data.demoWriteGeneration
						);
						if (page.data.demoSession !== session) return;
						if (
							operation === 'deleteGroup' &&
							action.searchParams.get('group') === formData.get('groupId')
						) {
							const next = new URL(action);
							next.searchParams.delete('group');
							next.searchParams.delete('/deleteGroup');
							next.searchParams.set('view', 'groups');
							next.searchParams.set('page', '1');
							await goto(next, { invalidateAll: true });
						} else await context.refresh();
						context.onSuccess();
					} catch (cause) {
						handle.error = context.language.t(demoSaveError(cause));
					} finally {
						handle.pending = false;
					}
				})();
				return;
			};
			return handle;
		}
	};
	return adapter;
}

/** Default adapter instance for the MTG module seam. */
export const mtgDemoAdapter = createMtgDemoAdapter();
