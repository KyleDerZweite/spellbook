import type {
	CardstationCommandRequest,
	CardstationCommandResult
} from '@spellbook/contracts/cardstation-relay.ts';
import type {
	CardstationSortRuleV1,
	SortPredicate
} from '@spellbook/contracts/cardstation-sort-rule.ts';
import type { MessageKey } from '#lib/i18n/messages.ts';

/** Device-reported phase values with translations; anything else renders raw. */
const PHASE_KEYS = {
	idle: 'cardstation.phase.idle',
	sorting: 'cardstation.phase.sorting',
	paused: 'cardstation.phase.paused',
	homing: 'cardstation.phase.homing',
	error: 'cardstation.phase.error'
} as const satisfies Record<string, MessageKey>;

export function cardstationPhaseKey(phase: string): MessageKey | null {
	return PHASE_KEYS[phase as keyof typeof PHASE_KEYS] ?? null;
}

export const CARDSTATION_SLOTS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

/** Slot 1 sits at the top; slots continue clockwise. Values are percentages of the ring box. */
export function slotPosition(slot: number, radius = 40): { x: number; y: number } {
	const angle = ((slot - 1) / CARDSTATION_SLOTS.length) * 2 * Math.PI - Math.PI / 2;
	const round = (value: number) => Math.round(value * 100) / 100;
	return { x: round(50 + radius * Math.cos(angle)), y: round(50 + radius * Math.sin(angle)) };
}

function split(name: string, field: SortPredicate['field'], values: readonly string[]) {
	return {
		dsl: 'spellbook.cardstation.sort',
		version: 1,
		name,
		rules: values.map((value, index) => ({ when: [{ field, oneOf: [value] }], slot: index + 1 })),
		fallbackSlot: 8
	} satisfies CardstationSortRuleV1;
}

/** Built-in presets. Slot 8 is the Reject slot for unreliable or unmatched cards. */
export const CARDSTATION_PRESETS = {
	color: split('Color split', 'printedColor', [
		'white',
		'blue',
		'black',
		'red',
		'green',
		'multicolor',
		'colorless'
	]),
	rarity: split('Rarity split', 'rarity', [
		'common',
		'uncommon',
		'rare',
		'mythic',
		'special',
		'bonus'
	])
} as const satisfies Record<string, CardstationSortRuleV1>;
export type CardstationPreset = keyof typeof CARDSTATION_PRESETS;

/** Predicate groups of the active rule that route cards to this slot. */
export function slotPredicates(
	rule: CardstationSortRuleV1 | null,
	slot: number
): SortPredicate[][] {
	return rule?.rules.filter((entry) => entry.slot === slot).map((entry) => entry.when) ?? [];
}

export type CommandFeedback =
	| { kind: 'accepted' }
	| { kind: 'rejected'; reason: string | null }
	| { kind: 'offline' | 'timeout' | 'failed' };

export async function sendCardstationCommand(
	deviceId: string,
	command: CardstationCommandRequest,
	request: typeof fetch = fetch
): Promise<CommandFeedback> {
	let response: Response;
	try {
		response = await request(
			`/api/v1/mtg/cardstation/devices/${encodeURIComponent(deviceId)}/commands`,
			{
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(command)
			}
		);
	} catch {
		return { kind: 'failed' };
	}
	const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
	if (response.ok && body) {
		const result = body as unknown as CardstationCommandResult;
		return result.status === 'accepted'
			? { kind: 'accepted' }
			: { kind: 'rejected', reason: result.reason };
	}
	if (response.status === 409 && body?.kind === 'DeviceOffline') return { kind: 'offline' };
	if (response.status === 409 && body?.kind === 'CommandTimeout') return { kind: 'timeout' };
	return { kind: 'failed' };
}
