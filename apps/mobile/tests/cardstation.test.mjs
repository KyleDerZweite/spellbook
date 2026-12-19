import assert from 'node:assert/strict';
import test from 'node:test';
import {
	CARDSTATION_SLOT_COUNT,
	SORT_RULE_PRESETS,
	activePreset,
	commandOutcome,
	controlsBlocked,
	normalizeSlots,
	phaseMessage,
	slotOffset
} from '../src/cardstation.ts';

const device = (overrides = {}) => ({
	deviceId: 'dev',
	name: 'Station',
	connectionState: 'online',
	connectedAt: null,
	lastSeenAt: '2026-01-01T00:00:00.000Z',
	snapshot: {
		revision: 1,
		phase: 'idle',
		positionKnown: true,
		simulation: false,
		controlsEnabled: true,
		slots: [],
		activeRule: SORT_RULE_PRESETS.color,
		job: null,
		updatedAt: '2026-01-01T00:00:00.000Z'
	},
	...overrides
});

test('normalizes reported slots into eight ordered positions', () => {
	const slots = normalizeSlots([{ slot: 3, label: 'Blue' }]);
	assert.equal(slots.length, CARDSTATION_SLOT_COUNT);
	assert.deepEqual(
		slots.map((entry) => entry.slot),
		[1, 2, 3, 4, 5, 6, 7, 8]
	);
	assert.deepEqual(slots[2].report, { slot: 3, label: 'Blue' });
	assert.equal(slots[0].report, null);
});

test('places slot 1 at the top and continues clockwise', () => {
	const radius = 100;
	const one = slotOffset(1, radius);
	const three = slotOffset(3, radius);
	assert.ok(Math.abs(one.x) < 1e-9);
	assert.equal(one.y, -radius);
	assert.equal(three.x, radius);
	assert.ok(Math.abs(three.y) < 1e-9);
});

test('presets are valid Sort Rule v1 documents using slot 8 as fallback', () => {
	for (const rule of Object.values(SORT_RULE_PRESETS)) {
		assert.equal(rule.dsl, 'spellbook.cardstation.sort');
		assert.equal(rule.version, 1);
		assert.equal(rule.fallbackSlot, 8);
		assert.ok(rule.rules.length > 0);
		for (const entry of rule.rules) {
			assert.ok(entry.when.length > 0);
			assert.ok(entry.slot >= 1 && entry.slot <= 8);
		}
	}
	assert.equal(activePreset(SORT_RULE_PRESETS.rarity), 'rarity');
	assert.equal(activePreset(null), undefined);
	assert.equal(activePreset({ ...SORT_RULE_PRESETS.color, name: 'Custom name' }), 'color');
});

test('controls are blocked for read-only, stale, offline, disabled and pending states', () => {
	assert.equal(controlsBlocked(device(), false), undefined);
	assert.equal(controlsBlocked(device(), false, { readOnly: true }), 'readOnly');
	assert.equal(controlsBlocked(device(), false, { stale: true }), 'stale');
	assert.equal(controlsBlocked(device({ connectionState: 'offline' }), false), 'offline');
	assert.equal(
		controlsBlocked(device({ snapshot: { ...device().snapshot, controlsEnabled: false } }), false),
		'disabled'
	);
	assert.equal(controlsBlocked(device(), true), 'pending');
});

test('maps command results and known phases', () => {
	assert.deepEqual(commandOutcome({ status: 'accepted', reason: null }), { kind: 'accepted' });
	assert.deepEqual(commandOutcome({ status: 'rejected', reason: 'Jam' }), {
		kind: 'rejected',
		reason: 'Jam'
	});
	assert.equal(phaseMessage('sorting'), 'phase_sorting');
	assert.equal(phaseMessage('custom'), undefined);
});
