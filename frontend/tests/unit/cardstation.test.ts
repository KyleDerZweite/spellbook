import { describe, expect, it } from 'vitest';
import { parseCardstationSortRule } from '@spellbook/contracts/cardstation-sort-rule.ts';
import {
	CARDSTATION_PRESETS,
	sendCardstationCommand,
	slotPosition,
	slotPredicates
} from '../../src/lib/mtg/cardstation.ts';

const reply = (status: number, body: unknown) => async () =>
	new Response(JSON.stringify(body), { status });

describe('Cardstation slot layout', () => {
	it('places slot 1 at the top and continues clockwise', () => {
		expect(slotPosition(1)).toEqual({ x: 50, y: 10 });
		expect(slotPosition(3)).toEqual({ x: 90, y: 50 });
		expect(slotPosition(5)).toEqual({ x: 50, y: 90 });
		expect(slotPosition(7)).toEqual({ x: 10, y: 50 });
	});
});

describe('Cardstation presets', () => {
	it.each(Object.entries(CARDSTATION_PRESETS))('%s is a valid Sort Rule v1', (_, rule) => {
		expect(parseCardstationSortRule(rule)).toEqual(rule);
		expect(rule.fallbackSlot).toBe(8);
	});
	it('maps active rule predicates to slots', () => {
		expect(slotPredicates(CARDSTATION_PRESETS.color, 2)).toEqual([
			[{ field: 'printedColor', oneOf: ['blue'] }]
		]);
		expect(slotPredicates(CARDSTATION_PRESETS.rarity, 8)).toEqual([]);
		expect(slotPredicates(null, 1)).toEqual([]);
	});
});

describe('Cardstation command feedback', () => {
	const send = (request: typeof fetch) => sendCardstationCommand('d', { type: 'start' }, request);
	it('reports device decisions', async () => {
		expect(await send(reply(200, { status: 'accepted', reason: null }))).toEqual({
			kind: 'accepted'
		});
		expect(await send(reply(200, { status: 'rejected', reason: 'Jam' }))).toEqual({
			kind: 'rejected',
			reason: 'Jam'
		});
	});
	it('maps 409 kinds and other failures', async () => {
		expect(await send(reply(409, { kind: 'DeviceOffline' }))).toEqual({ kind: 'offline' });
		expect(await send(reply(409, { kind: 'CommandTimeout' }))).toEqual({ kind: 'timeout' });
		expect(await send(reply(500, {}))).toEqual({ kind: 'failed' });
		expect(
			await send(async () => {
				throw new TypeError('network');
			})
		).toEqual({ kind: 'failed' });
	});
});
