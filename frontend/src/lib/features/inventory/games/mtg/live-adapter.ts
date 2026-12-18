import type { SubmitFunction } from '$app/forms';
import { tick } from 'svelte';
import { page } from '$app/state';
import type {
	InventoryAcknowledgement,
	InventoryEntry,
	InventoryPage as RawInventoryPage,
	InventoryQuery
} from '@spellbook/contracts/inventory.ts';
import { inventoryUrl } from '#lib/inventory/window.ts';
import {
	effectiveInventoryUrl,
	inventoryAction,
	submittedDraftMatches
} from '#lib/mtg/inventory-action.ts';
import { workspaceSavedState } from '#lib/saved-state/workspace.svelte.ts';
import { GroupMutationHandle } from '../../group-mutation.svelte.ts';
import type {
	InventoryAdapterRuntime,
	InventoryDataAdapter,
	InventoryDetailResponse,
	InventoryEntrySubmitHost,
	InventoryGroupMutationContext,
	InventoryGroupMutationHandle,
	InventoryLocation,
	InventoryRevisionChanged
} from '../../types.ts';
import {
	mtgItem,
	mtgPage,
	type MtgFacets,
	type MtgItem,
	type MtgMeta,
	type MtgPage,
	type RawMtgPage
} from './model.ts';

const MTG_ROUTE = '/mtg/inventory';

export function createMtgLiveAdapter(): InventoryDataAdapter<
	MtgItem,
	MtgMeta,
	InventoryQuery,
	MtgFacets
> {
	const pendingRequests = new Map<string, string>();

	async function fetchRawPage(
		query: InventoryQuery,
		revision: string | undefined,
		signal: AbortSignal,
		runtime: InventoryAdapterRuntime
	): Promise<RawInventoryPage | InventoryRevisionChanged> {
		const response = await fetch(`/api/v1/mtg/inventory?${inventoryUrl(query, revision)}`, {
			signal
		});
		if (response.status === 401) {
			if (runtime.publication() && runtime.account() === page.data.user?.accountId)
				runtime.expireSavedState();
			throw new Error(runtime.language.t('ui.Sign.in.again.to.load.inventory'));
		}
		const result = await response.json();
		if (
			response.status === 404 &&
			result.kind === 'GroupNotFound' &&
			query.group &&
			new URLSearchParams(effectiveInventoryUrl(page).search).get('group')?.toLowerCase() ===
				query.group &&
			runtime.publication() &&
			runtime.account() === page.data.user?.accountId &&
			!signal.aborted
		) {
			await runtime.onGroupNotFound();
		}
		if (!response.ok && result.kind !== 'RevisionChanged')
			throw new Error(
				result.message ?? runtime.language.t('ui.Could.not.load.inventory.Try.again')
			);
		return result;
	}

	const adapter: InventoryDataAdapter<MtgItem, MtgMeta, InventoryQuery, MtgFacets> = {
		readOnly: false,
		routePath: MTG_ROUTE,
		toPage: (value) => mtgPage(value as RawMtgPage),
		toItem: (entry) => mtgItem(entry as RawInventoryEntry),
		async fetchPage(query, revision, signal, runtime) {
			const result = await fetchRawPage(query, revision, signal, runtime);
			return result.kind === 'RevisionChanged' ? result : mtgPage(result);
		},
		async fetchLocation(query, entryId, revision, signal, runtime) {
			const response = await fetch(
				`/api/v1/mtg/inventory/${entryId}/location?${inventoryUrl(query, revision)}`,
				{ signal }
			);
			if (response.status === 401 && runtime.publication()) {
				runtime.expireSavedState();
				throw new Error(runtime.language.t('ui.Authentication.required'));
			}
			const result = await response.json();
			if (!response.ok && result.kind !== 'RevisionChanged')
				throw new Error(runtime.language.t('ui.Could.not.restore.the.inventory.position'));
			return result as InventoryLocation | InventoryRevisionChanged;
		},
		async fetchEntry(id): Promise<InventoryDetailResponse<MtgItem>> {
			const response = await fetch(`/api/v1/mtg/inventory/${id}`);
			return {
				status: response.status,
				ok: response.ok,
				json: async () => {
					const detail = (await response.json()) as { entry: RawInventoryEntry };
					return { entry: mtgItem(detail.entry) };
				}
			};
		},
		actionHref: (name, current) => inventoryAction(name, current),
		async invalidateSource() {},
		createEntrySubmit(host: InventoryEntrySubmitHost<MtgItem, MtgMeta>): SubmitFunction {
			return ({ formData, action, cancel }) => {
				if (host.pendingId) {
					cancel();
					return;
				}
				const payload =
					(host.account() ?? 'session') +
					action.pathname +
					action.search +
					JSON.stringify([...formData.entries()].filter(([name]) => name !== 'requestId'));
				const requestId = pendingRequests.get(payload) ?? crypto.randomUUID();
				pendingRequests.set(payload, requestId);
				formData.set('requestId', requestId);
				const write = host.beginWrite();
				const id = String(formData.get('entryId'));
				const card = host.item(id);
				const submitted = {
					id,
					notes: String(formData.get('notes') ?? ''),
					quantity: Number(formData.get('quantity'))
				};
				const submittedAccount = host.account() ?? 'session';
				const submittedOpening = host.inspectionToken();
				const currentAttempt = () =>
					(write?.current() ?? true) &&
					host.isHydrated() &&
					submittedAccount === (host.account() ?? 'session');
				const currentEditor = () =>
					currentAttempt() &&
					host.inspectionToken() === submittedOpening &&
					host.inspectionEntryId() === id &&
					formData.has('notes');
				const removing = action.searchParams.has('/remove');
				host.setPendingId(id);
				host.setStatus(host.language.t('ui.Saving'));
				host.setMutationError('');
				return async ({ result, update }) => {
					try {
						if (result.type === 'success') {
							pendingRequests.delete(payload);
							if (host.isHydrated() && submittedAccount === (host.account() ?? 'session'))
								host.confirmWrite();
							if (!currentAttempt()) return;
							if (currentEditor() && result.data?.acknowledgement) {
								host.applyConfirmedBases(
									formData,
									result.data.acknowledgement as InventoryAcknowledgement
								);
							}
							const cards = host.listCards();
							const index = cards.findIndex((entry) => entry.id === id);
							const neighbor = cards[index + 1] ?? cards[index - 1];
							const focus = document.activeElement;
							await update({ reset: false, refreshAll: false, navigate: false });
							if (focus instanceof HTMLElement && focus.isConnected)
								focus.focus({ preventScroll: true });
							if (!currentAttempt()) return;
							if (
								!removing &&
								currentEditor() &&
								submittedDraftMatches(submitted, host.draftState())
							)
								host.setDraftDirty(false);
							await host.refreshInventory(submittedAccount);
							if (!currentAttempt()) return;
							if (removing) {
								if (neighbor) await host.restoreAnchor(neighbor.id);
								await tick();
								await host.finishRemoval(id, neighbor?.id ?? null);
							}
							host.setStatus(
								removing
									? host.language.t('message.p0.removed', {
											p0: String(card?.name ?? host.language.t('ui.Entry'))
										})
									: host.language.t('message.p0.saved', {
											p0: String(card?.name ?? host.language.t('ui.Quantity'))
										})
							);
						} else if (result.type === 'redirect') {
							await update();
						} else {
							if (!currentAttempt()) return;
							if (currentEditor() && result.type === 'failure' && result.data?.latestNotes)
								host.setNotesConflict(
									result.data.latestNotes as { notes: string; notesRevision: string }
								);
							host.setMutationError(
								result.type === 'failure' && typeof result.data?.message === 'string'
									? result.data.message
									: host.language.t('ui.Could.not.save.this.change.Try.again')
							);
							host.setStatus('');
							if (removing) await host.refreshTargets();
						}
					} catch {
						if (!currentAttempt()) return;
						host.setMutationError(
							host.language.t('ui.Could.not.refresh.inventory.Reload.before.trying.again')
						);
						host.setStatus('');
					} finally {
						write?.complete();
						host.setPendingId(null);
					}
				};
			};
		},
		clearPendingRequests() {
			pendingRequests.clear();
		},
		createGroupMutation(context: InventoryGroupMutationContext): InventoryGroupMutationHandle {
			const handle = new GroupMutationHandle();
			const requests = new Map<string, string>();
			handle.submit = ({ cancel, action, formData }) => {
				if (handle.pending) {
					cancel();
					return;
				}
				const account = context.account();
				const payload =
					account +
					action.pathname +
					action.search +
					JSON.stringify([...formData.entries()].filter(([name]) => name !== 'requestId'));
				const requestId = requests.get(payload) ?? crypto.randomUUID();
				requests.set(payload, requestId);
				formData.set('requestId', requestId);
				const write = workspaceSavedState.beginWrite(['inventory']);
				handle.pending = true;
				handle.error = '';
				return async ({ result, update }) => {
					try {
						if (!write.current()) return;
						if (result.type === 'success' && result.data?.success) {
							requests.delete(payload);
							await update({ reset: false, refreshAll: false, navigate: false });
							if (!write.current() || account !== context.account()) return;
							await context.refresh();
							if (write.current() && account === context.account()) context.onSuccess();
						} else if (result.type === 'redirect') {
							requests.delete(payload);
							await update({ reset: false });
							if (write.current() && account === context.account()) context.onSuccess();
						} else
							handle.error =
								result.type === 'failure' && typeof result.data?.message === 'string'
									? result.data.message
									: 'Could not save this change. Try again.';
					} catch {
						handle.error = 'Could not refresh inventory. Reload before trying again.';
					} finally {
						write.complete();
						handle.pending = false;
					}
				};
			};
			return handle;
		}
	};
	return adapter;
}

type RawInventoryEntry = InventoryEntry;

/** Default adapter instance for the MTG module seam. */
export const mtgLiveAdapter = createMtgLiveAdapter();
