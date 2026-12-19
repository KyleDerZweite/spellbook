import { HttpError, type Api, type EventStream } from './api';
import type {
	CardstationCommand,
	CardstationCommandResult,
	CardstationDevice,
	CommandOutcome
} from './cardstation';
import { cardstationEventsPath } from './cardstation-stream';

/** Typed transport seam over the existing Cardstation relay REST and SSE routes. */
export type CardstationClient = {
	list(signal: AbortSignal): Promise<CardstationDevice[]>;
	events(deviceId: string, signal: AbortSignal): Promise<Response>;
	sendCommand(deviceId: string, command: CardstationCommand): Promise<CardstationCommandResult>;
};

/**
 * The single adapter between the mobile UI and the account-scoped Cardstation relay.
 *
 * TODO(#199): widen device/job authority once scoped job permissions are decided.
 * TODO(#200): replace the flat start/pause/stop seam with replay-safe job intent/results.
 * TODO(#196, #197): add Physical Box assignment and quantity reconciliation when defined.
 * TODO(#205): revisit pairing and phone responsibilities when the role split is accepted.
 */
export function createCardstationClient(api: Api, stream: EventStream): CardstationClient {
	return {
		async list(signal) {
			const result = await api('get', '/api/v1/mtg/cardstation/devices', { signal });
			return result.devices;
		},
		events(deviceId, signal) {
			return stream(cardstationEventsPath(deviceId), signal);
		},
		sendCommand(deviceId, command) {
			return api('post', '/api/v1/mtg/cardstation/devices/{deviceId}/commands', {
				path: { deviceId },
				body: command
			});
		}
	};
}

export function commandFailure(error: unknown): CommandOutcome {
	if (error instanceof HttpError && error.status === 409) {
		if (error.kind === 'DeviceOffline') return { kind: 'offline' };
		if (error.kind === 'CommandTimeout') return { kind: 'timeout' };
	}
	return { kind: 'error', error };
}
