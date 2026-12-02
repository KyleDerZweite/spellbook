import { requireUuid } from '#lib/server/http/request.ts';
import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { inventoryApplication } from '#lib/server/data/inventory-window.ts';
import { inventoryBrowseQuery } from '#lib/server/data/inventory-browsing.ts';
import { requireSameOrigin } from '#lib/server/auth/local.ts';
import {
	AllocationConflictError,
	RemoteError,
	RequestConflictError
} from '#lib/server/remote/errors.ts';
import { ValidationError } from '@spellbook/contracts/validation.ts';
import type {
	EntryPhysicalAllocations,
	PhysicalBox,
	PhysicalBoxRelocationRequest
} from '@spellbook/contracts/physical-boxes.ts';

const boxesPath = '/api/v1/mtg/physical-boxes';

export const load: PageServerLoad = async ({ locals, params, url }) => {
	if (!locals.user) redirect(303, '/auth/login?returnTo=/mtg/inventory');
	const entryId = requireUuid(params.entryId, 'entryId');
	const detail = await inventoryApplication.getEntry(locals.user, entryId);
	const { demoSession } = locals;
	if (!detail && !demoSession) error(404, 'Inventory entry not found');
	const groups = await inventoryApplication.page(locals.user, {
		...inventoryBrowseQuery(url).query,
		view: 'groups',
		group: null
	});
	if (groups.kind !== 'Page') throw new Error('Initial Groups must be current');
	// Physical storage is server-owned; the local Demo keeps only virtual Boxes.
	const [physicalBoxes, entryAllocations] =
		demoSession || !detail
			? [[], null]
			: await Promise.all([
					locals.api.request<PhysicalBox[]>(boxesPath),
					locals.api.request<EntryPhysicalAllocations | null>(
						`/api/v1/mtg/inventory/${entryId}/physical-allocations`,
						{ allowNotFound: true }
					)
				]);
	return {
		detail,
		groups: groups.groups,
		physicalBoxes,
		entryAllocations,
		requestIds: {
			notes: crypto.randomUUID(),
			groups: crypto.randomUUID(),
			remove: crypto.randomUUID(),
			relocate: crypto.randomUUID()
		},
		returnTo: '/mtg/inventory' + url.search
	};
};

export const actions: Actions = {
	relocate: async (event) => {
		requireSameOrigin(event);
		if (!event.locals.user) redirect(303, '/auth/login?returnTo=/mtg/inventory');
		const form = await event.request.formData();
		const box = (name: string) => String(form.get(name) ?? '') || null;
		const input: PhysicalBoxRelocationRequest = {
			requestId: String(form.get('requestId') ?? ''),
			entryId: requireUuid(event.params.entryId, 'entryId'),
			fromBoxId: box('fromBoxId'),
			toBoxId: box('toBoxId'),
			quantity: Number(form.get('quantity'))
		};
		try {
			await event.locals.api.request(`${boxesPath}/relocations`, {
				method: 'POST',
				body: input
			});
		} catch (cause) {
			if (cause instanceof AllocationConflictError)
				return fail(409, {
					relocation: { ...input, error: 'conflict' as const, available: cause.allocatedQuantity }
				});
			if (cause instanceof RequestConflictError)
				return fail(409, {
					relocation: { ...input, requestId: crypto.randomUUID(), error: 'request' as const }
				});
			if (cause instanceof ValidationError || (cause instanceof RemoteError && cause.status < 500))
				return fail(cause instanceof RemoteError ? cause.status : 400, {
					relocation: { ...input, error: 'invalid' as const }
				});
			throw cause;
		}
		const next = new URL(event.url);
		next.searchParams.delete('/relocate');
		redirect(303, next.pathname + next.search);
	}
};
