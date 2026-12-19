import type { Schema } from './api';
import type { Message } from './i18n';

export type CardstationDevice = Schema<'CardstationDeviceSummary'>;
export type CardstationSlot = Schema<'CardstationSlotSnapshot'>;
export type CardstationSortRule = Schema<'CardstationSortRuleV1'>;
export type CardstationCommand = Schema<'CardstationCommandRequest'>;
export type CardstationCommandResult = Schema<'CardstationCommandResult'>;

export const CARDSTATION_SLOT_COUNT = 8;
export const CARDSTATION_REFRESH_MS = 3000;

/** Always eight positions in order; positions the device did not report stay empty. */
export function normalizeSlots(slots: readonly CardstationSlot[] | undefined) {
	return Array.from({ length: CARDSTATION_SLOT_COUNT }, (_, index) => {
		const slot = index + 1;
		return { slot, report: slots?.find((item) => item.slot === slot) ?? null };
	});
}

/** Ring position of a slot as offsets from the hub center, slot 1 at the top, clockwise. */
export function slotOffset(slot: number, radius: number) {
	const angle = ((slot - 1) / CARDSTATION_SLOT_COUNT) * 2 * Math.PI - Math.PI / 2;
	return { x: Math.round(Math.cos(angle) * radius), y: Math.round(Math.sin(angle) * radius) };
}

type SortPredicate = CardstationSortRule['rules'][number]['when'][number];

const PHASE_MESSAGES: Record<string, Message> = {
	idle: 'phase_idle',
	sorting: 'phase_sorting',
	paused: 'phase_paused',
	homing: 'phase_homing',
	error: 'phase_error'
};

/** Translated message for known device phases; callers render unknown phases verbatim. */
export function phaseMessage(phase: string): Message | undefined {
	return PHASE_MESSAGES[phase];
}

/** One rule per predicate, filling slots from 1 in order. */
function rule(name: string, predicates: SortPredicate[]): CardstationSortRule {
	return {
		dsl: 'spellbook.cardstation.sort',
		version: 1,
		name,
		rules: predicates.map((predicate, index) => ({ when: [predicate], slot: index + 1 })),
		fallbackSlot: CARDSTATION_SLOT_COUNT
	};
}

const colors = ['white', 'blue', 'black', 'red', 'green', 'multicolor', 'colorless'] as const;

/** Sort Rule v1 presets. Slot 8 is the fallback for unreliable or unmatched cards. */
export const SORT_RULE_PRESETS = {
	color: rule(
		'Printed color',
		colors.map((color) => ({ field: 'printedColor', oneOf: [color] }))
	),
	rarity: rule('Rarity', [
		{ field: 'rarity', oneOf: ['common'] },
		{ field: 'rarity', oneOf: ['uncommon'] },
		{ field: 'rarity', oneOf: ['rare'] },
		{ field: 'rarity', oneOf: ['mythic'] },
		{ field: 'rarity', oneOf: ['special', 'bonus'] }
	])
};
export type SortRulePreset = keyof typeof SORT_RULE_PRESETS;

/** Preset whose rule the device currently reports, matched by content rather than name. */
export function activePreset(active: CardstationSortRule | null | undefined) {
	if (!active) return undefined;
	const body = JSON.stringify({ rules: active.rules, fallbackSlot: active.fallbackSlot });
	return (Object.keys(SORT_RULE_PRESETS) as SortRulePreset[]).find(
		(key) =>
			JSON.stringify({
				rules: SORT_RULE_PRESETS[key].rules,
				fallbackSlot: SORT_RULE_PRESETS[key].fallbackSlot
			}) === body
	);
}

/** Why remote controls are unavailable, or undefined when commands may be sent. */
export function controlsBlocked(
	device: CardstationDevice,
	pending: boolean,
	options: { stale?: boolean; readOnly?: boolean } = {}
) {
	if (options.readOnly) return 'readOnly' as const;
	if (options.stale) return 'stale' as const;
	if (device.connectionState !== 'online') return 'offline' as const;
	if (!device.snapshot?.controlsEnabled) return 'disabled' as const;
	if (pending) return 'pending' as const;
	return undefined;
}

export type CommandOutcome =
	| { kind: 'accepted' }
	| { kind: 'rejected'; reason: string | null }
	| { kind: 'offline' | 'timeout' }
	| { kind: 'error'; error: unknown };

export function commandOutcome(result: CardstationCommandResult): CommandOutcome {
	return result.status === 'accepted'
		? { kind: 'accepted' }
		: { kind: 'rejected', reason: result.reason };
}

export function deviceLabel(device: CardstationDevice) {
	return device.name?.trim() || device.deviceId.slice(0, 8);
}
