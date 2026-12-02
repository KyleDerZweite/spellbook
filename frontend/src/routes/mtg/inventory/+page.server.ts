import { localizeMessage } from '#lib/i18n/presentation.ts';
import type { Locale } from '#lib/i18n/locale.ts';
import { error, fail, redirect, type ActionFailure } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { translate } from '#lib/i18n/messages.ts';
import {
	AllocationConflictError,
	InventoryGroupConflictError,
	InventoryGroupNotFoundError,
	InventoryGroupNameError
} from '#lib/server/remote/errors.ts';
import {
	InventoryQuantityChangedError,
	InventoryNotFoundError,
	NotesConflictError,
	removeInventoryCard,
	updateInventoryCard
} from '#lib/server/data/inventory.ts';
import {
	createInventoryGroup,
	deleteInventoryGroup,
	renameInventoryGroup,
	replaceInventoryGroupMemberships
} from '#lib/server/data/inventory-groups.ts';
import { RequestConflictError } from '#lib/server/data/request-fingerprint.ts';
import { RemoteError } from '#lib/server/remote/errors.ts';
import { ValidationError } from '@spellbook/contracts/validation.ts';
import { DEFAULT_GAME } from '#lib/state/activeGame.svelte.ts';
import { inventoryApplication } from '#lib/server/data/inventory-window.ts';

import {
	inventoryBrowseQuery,
	clampBrowsePagination
} from '#lib/server/data/inventory-browsing.ts';
import { browsePaginationHref } from '#lib/browsing/pagination.ts';

function inventoryDisplayMessage(locale: Locale, cause: unknown): string {
	if (cause instanceof AllocationConflictError)
		return translate(locale, 'physicalStorage.reduceConflict', {
			allocated: String(cause.allocatedQuantity)
		});
	if (cause instanceof InventoryGroupNotFoundError)
		return localizeMessage(locale, 'Inventory box not found');
	if (cause instanceof InventoryGroupConflictError)
		return localizeMessage(locale, 'A box with this name already exists');
	if (cause instanceof InventoryGroupNameError)
		return localizeMessage(locale, 'Box name must contain 1 to 64 characters');
	return localizeMessage(locale, cause instanceof Error ? cause.message : '');
}

export const load: PageServerLoad = async ({ locals, parent, url, request }) => {
	if (!locals.user) {
		throw redirect(303, '/auth/login?returnTo=/mtg/inventory');
	}

	const { activeGame, demoSession } = await parent();
	const game = activeGame ?? DEFAULT_GAME;
	try {
		const { query, pagination } = inventoryBrowseQuery(url);
		let window;
		try {
			window = await inventoryApplication.page(locals.user, query);
		} catch (cause) {
			if (!demoSession || !query.group || !(cause instanceof InventoryGroupNotFoundError))
				throw cause;
			window = await inventoryApplication.page(locals.user, { ...query, group: null });
		}
		if (window.kind !== 'Page') throw new Error('Initial window must be current');
		const total =
			query.view === 'groups' && !query.group ? window.groupCount : window.matching.entryCount;
		let clamped = clampBrowsePagination(pagination, total);
		if (!demoSession && clamped.page !== pagination.page) {
			if (request.method !== 'POST') redirect(307, browsePaginationHref(url, clamped));
			// Native action results must survive range correction without replaying the POST.
			window = await inventoryApplication.page(
				locals.user,
				{ ...query, offset: clamped.offset, limit: clamped.limit },
				window.revision
			);
			if (window.kind === 'RevisionChanged') {
				clamped = clampBrowsePagination(pagination, 0);
				window = await inventoryApplication.page(locals.user, {
					...query,
					offset: clamped.offset,
					limit: clamped.limit
				});
			}
			if (window.kind !== 'Page') throw new Error('Initial window must be current');
		}
		return {
			pagination: demoSession ? pagination : clamped,
			requestedDemoQuery: demoSession ? query : null,
			requestId: crypto.randomUUID(),
			window,

			groups: window.groups,
			memberships: window.memberships,
			groupsView: window.query.view === 'groups',
			selectedGroupId: window.query.group,
			setNames: Object.fromEntries(window.sets.map((s) => [s.code, s.name])),
			viewedAt: new Date(window.viewedAt),
			stats: {
				total: window.totals.copyCount,
				unique: window.totals.canonicalCardCount,
				foils: window.totals.foilEntryCount,
				sets: window.totals.setCount,
				completedSets: 0
			}
		};
	} catch (cause) {
		if (cause instanceof RemoteError && cause.kind === 'InvalidInventoryCount')
			error(500, 'Inventory totals cannot be represented exactly.');
		if (cause instanceof RemoteError && cause.kind === 'Unauthenticated')
			error(401, 'Authentication required');
		if (cause instanceof InventoryGroupNotFoundError)
			error(404, inventoryDisplayMessage(locals.locale, cause));
		if (cause instanceof ValidationError) {
			error(400, inventoryDisplayMessage(locals.locale, cause));
		}
		throw cause;
	}
};

interface NotesRecovery {
	entryId: string;
	notes: string;
	notesRevision: string;
	quantity: number;
	requestId: string;
	quantityBase: number;
	notesOriginal: string;
}
interface InventoryFormFailure {
	message: string;
	notesRecovery?: NotesRecovery;
	latestNotes?: { entryId: string; notes: string; notesRevision: string };
}
function mutationFailure(
	locale: Locale,
	cause: unknown,
	draft?: NotesRecovery
): ActionFailure<InventoryFormFailure> {
	if (cause instanceof NotesConflictError)
		return fail(409, {
			message: inventoryDisplayMessage(locale, cause),
			notesRecovery: draft,
			latestNotes: cause.latest
		});
	if (
		cause instanceof InventoryQuantityChangedError ||
		cause instanceof RequestConflictError ||
		cause instanceof AllocationConflictError
	)
		return fail(409, { message: inventoryDisplayMessage(locale, cause) });
	if (cause instanceof InventoryNotFoundError)
		return fail(404, {
			message: inventoryDisplayMessage(locale, cause),
			notesRecovery: draft
		});
	if (cause instanceof ValidationError)
		return fail(400, {
			message: inventoryDisplayMessage(locale, cause),
			notesRecovery: draft
		});
	throw cause;
}
export const actions = {
	createGroup: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/auth/login?returnTo=/mtg/inventory');
		const form = await request.formData();
		try {
			const acknowledgement = await createInventoryGroup(locals.user, {
				requestId: String(form.get('requestId') ?? ''),
				name: String(form.get('name') ?? '')
			});
			return { success: true, acknowledgement, groupId: acknowledgement.groups[0]?.groupId };
		} catch (cause) {
			return mutationFailure(locals.locale, cause);
		}
	},
	renameGroup: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/auth/login?returnTo=/mtg/inventory');
		const form = await request.formData();
		try {
			const acknowledgement = await renameInventoryGroup(locals.user, {
				requestId: String(form.get('requestId') ?? ''),
				groupId: String(form.get('groupId') ?? ''),
				name: String(form.get('name') ?? '')
			});
			return { success: true, acknowledgement };
		} catch (cause) {
			return mutationFailure(locals.locale, cause);
		}
	},
	deleteGroup: async ({ request, locals, url }) => {
		if (!locals.user) redirect(303, '/auth/login?returnTo=/mtg/inventory');
		const form = await request.formData();
		try {
			const acknowledgement = await deleteInventoryGroup(locals.user, {
				requestId: String(form.get('requestId') ?? ''),
				groupId: String(form.get('groupId') ?? '')
			});
			if (
				url.searchParams.get('group')?.toLowerCase() ===
				String(form.get('groupId') ?? '').toLowerCase()
			) {
				const next = new URL(url);
				next.searchParams.delete('group');
				next.searchParams.delete('/deleteGroup');
				next.searchParams.set('view', 'groups');
				next.searchParams.set('page', '1');
				redirect(303, next.pathname + next.search);
			}
			return { success: true, acknowledgement };
		} catch (cause) {
			return mutationFailure(locals.locale, cause);
		}
	},
	assignGroups: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/auth/login?returnTo=/mtg/inventory');
		const form = await request.formData();
		try {
			const acknowledgement = await replaceInventoryGroupMemberships(locals.user, {
				requestId: String(form.get('requestId') ?? ''),
				entryId: String(form.get('entryId') ?? ''),
				groupIds: form.getAll('groupId').map(String)
			});
			return { success: true, acknowledgement };
		} catch (cause) {
			return mutationFailure(locals.locale, cause);
		}
	},
	updateQuantity: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/auth/login?returnTo=/mtg/inventory');
		const form = await request.formData();
		const quantityChanged =
			form.has('quantity') &&
			(!form.has('quantityBase') ||
				Number(form.get('quantity')) !== Number(form.get('quantityBase')));
		const notesChanged =
			form.has('notes') &&
			(!form.has('notesOriginal') ||
				String(form.get('notes')) !== String(form.get('notesOriginal')) ||
				form.has('rebaseNotesRevision'));
		const input: import('@spellbook/contracts/inventory.ts').InventoryPatch = {
			requestId: form.has('rebaseNotesRevision')
				? String(form.get('rebaseRequestId') ?? '')
				: String(form.get('requestId') ?? ''),
			entryId: String(form.get('entryId') ?? ''),
			...(form.has('delta')
				? { delta: Number(form.get('delta')) }
				: quantityChanged
					? { quantity: Number(form.get('quantity')) }
					: {}),
			...(notesChanged || (form.has('notes') && !quantityChanged && !form.has('delta'))
				? {
						notes: String(form.get('notes') ?? ''),
						notesRevision: String(
							form.get('rebaseNotesRevision') ?? form.get('notesRevision') ?? ''
						)
					}
				: {})
		};
		try {
			const acknowledgement = await updateInventoryCard(locals.user, input);
			return { success: true, acknowledgement };
		} catch (cause) {
			return mutationFailure(
				locals.locale,
				cause,
				form.has('notes')
					? {
							entryId: input.entryId,
							requestId: input.requestId,
							quantity: Number(form.get('quantity') ?? 1),
							quantityBase: Number(form.get('quantityBase') ?? form.get('quantity') ?? 1),
							notesOriginal: String(form.get('notesOriginal') ?? ''),
							notes: String(form.get('notes') ?? ''),
							notesRevision: input.notesRevision ?? ''
						}
					: undefined
			);
		}
	},
	remove: async ({ request, locals }) => {
		if (!locals.user) redirect(303, '/auth/login?returnTo=/mtg/inventory');
		const form = await request.formData();
		try {
			const acknowledgement = await removeInventoryCard(locals.user, {
				requestId: String(form.get('requestId') ?? ''),
				entryId: String(form.get('entryId') ?? ''),
				expectedQuantity: Number(form.get('expectedQuantity'))
			});
			return { success: true, acknowledgement };
		} catch (cause) {
			return mutationFailure(locals.locale, cause);
		}
	}
} satisfies Actions;
