import { redirect } from '@sveltejs/kit';
import type { CardstationDeviceList } from '@spellbook/contracts/cardstation-relay.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, setHeaders }) => {
	setHeaders({ 'Cache-Control': 'private, no-store' });
	if (!locals.user) redirect(303, '/auth/login?returnTo=/mtg/cardstation');
	try {
		const list = await locals.api.request<CardstationDeviceList>('/api/v1/mtg/cardstation/devices');
		return { devices: list.devices, loadFailed: false };
	} catch {
		return { devices: [], loadFailed: true };
	}
};
