import { parseCardstationSortRule, type CardstationSortRuleV1 } from './cardstation-sort-rule.ts';
import { ValidationError } from './validation.ts';

/** Two-way relay between an outbound Cardstation socket and account clients. */
export type CardstationConnectionState = 'online' | 'offline';

export interface CardstationSlotSnapshot {
	/** Integer from 1 through 8, unique within a snapshot. */
	slot: number;
	label: string;
	boxId: string | null;
	boxName: string | null;
	cardCount: number;
	available: boolean;
	stale: boolean;
	observedAt: string | null;
}

export interface CardstationJobSnapshot {
	jobId: string | null;
	status: 'idle' | 'running' | 'paused' | 'stopping' | 'error';
	ruleName: string | null;
	processedCount: number;
	error: string | null;
}

/** Latest device-reported state. The API keeps it in memory and never derives Inventory from it. */
export interface CardstationDeviceSnapshot {
	revision: number;
	/** For example idle, sorting, paused, homing or error. */
	phase: string;
	positionKnown: boolean;
	simulation: boolean;
	controlsEnabled: boolean;
	slots: CardstationSlotSnapshot[];
	activeRule: CardstationSortRuleV1 | null;
	job: CardstationJobSnapshot | null;
	updatedAt: string;
}

export interface CardstationDeviceSummary {
	deviceId: string;
	name: string | null;
	connectionState: CardstationConnectionState;
	connectedAt: string | null;
	lastSeenAt: string;
	snapshot: CardstationDeviceSnapshot | null;
}

export interface CardstationDeviceList {
	devices: CardstationDeviceSummary[];
}

export const CARDSTATION_COMMAND_TYPES = ['set_sort_rule', 'start', 'pause', 'stop'] as const;
export type CardstationCommandType = (typeof CARDSTATION_COMMAND_TYPES)[number];

export type CardstationCommandRequest =
	| { type: 'set_sort_rule'; rule: CardstationSortRuleV1 }
	| { type: Exclude<CardstationCommandType, 'set_sort_rule'> };

/** HTTP 200 carries the device decision; offline and timeout failures are HTTP 409. */
export interface CardstationCommandResult {
	commandId: string;
	deviceId: string;
	type: CardstationCommandType;
	status: 'accepted' | 'rejected';
	reason: string | null;
	revision: number | null;
	completedAt: string;
}

/** Same acceptance as the API: rule is required for set_sort_rule and forbidden otherwise. */
export function parseCardstationCommandRequest(input: unknown): CardstationCommandRequest {
	if (input === null || typeof input !== 'object' || Array.isArray(input))
		throw new ValidationError('Cardstation command must be an object');
	const command = input as Record<string, unknown>;
	const type = command.type;
	if (!CARDSTATION_COMMAND_TYPES.includes(type as CardstationCommandType))
		throw new ValidationError('Unknown Cardstation command type');
	const keys = Object.keys(command);
	if (type === 'set_sort_rule') {
		if (keys.length !== 2 || !Object.hasOwn(command, 'rule'))
			throw new ValidationError('set_sort_rule needs exactly one rule');
		return { type, rule: parseCardstationSortRule(command.rule) };
	}
	if (keys.length !== 1) throw new ValidationError('Only set_sort_rule accepts a rule');
	return { type: type as Exclude<CardstationCommandType, 'set_sort_rule'> };
}
