export type CardstationStreamEvent = { event: string; data: string };
export type CardstationLiveStatus = 'connecting' | 'live' | 'retrying' | 'closed';

export const CARDSTATION_RECONNECT_BASE_MS = 1000;
export const CARDSTATION_RECONNECT_MAX_MS = 15000;
/** The API sends an SSE heartbeat every 15 seconds, so three missed beats mean the stream is dead. */
export const CARDSTATION_HEARTBEAT_TIMEOUT_MS = 45000;

export function cardstationEventsPath(deviceId: string) {
	return `/api/v1/mtg/cardstation/devices/${encodeURIComponent(deviceId)}/events`;
}

/** Exponential reconnect delay with jitter; attempt 0 is the first retry after a live stream ends. */
export function reconnectDelay(attempt: number, random: () => number = Math.random) {
	const step = Math.min(
		CARDSTATION_RECONNECT_MAX_MS,
		CARDSTATION_RECONNECT_BASE_MS * 2 ** Math.max(0, Math.min(Math.trunc(attempt), 5))
	);
	return Math.round(step * (0.75 + random() * 0.5));
}

export type StreamFailureAction = 'expired' | 'closed' | 'retry';

/** Missing, foreign and non-Cardstation devices all return 404 and must not be retried. */
export function streamFailureAction(status: number): StreamFailureAction {
	if (status === 401) return 'expired';
	if (status === 400 || status === 403 || status === 404) return 'closed';
	return 'retry';
}

/** Minimal Server-Sent Events parser for the Cardstation state stream. */
export class SseParser {
	private buffer = '';
	private event = '';
	private data: string[] = [];

	push(chunk: string): CardstationStreamEvent[] {
		this.buffer += chunk;
		const events: CardstationStreamEvent[] = [];
		for (;;) {
			const line = this.readLine();
			if (line === undefined) return events;
			const event = this.acceptLine(line);
			if (event) events.push(event);
		}
	}

	end(): CardstationStreamEvent[] {
		const events: CardstationStreamEvent[] = [];
		const line = this.readLine(true);
		if (line !== undefined) {
			const event = this.acceptLine(line);
			if (event) events.push(event);
		}
		const trailing = this.dispatch();
		if (trailing) events.push(trailing);
		return events;
	}

	private readLine(flush = false): string | undefined {
		const match = /[\r\n]/.exec(this.buffer);
		if (!match) {
			if (!flush || this.buffer.length === 0) return undefined;
			const line = this.buffer;
			this.buffer = '';
			return line;
		}
		const index = match.index;
		if (this.buffer[index] === '\r' && index === this.buffer.length - 1 && !flush) return undefined;
		const width = this.buffer[index] === '\r' && this.buffer[index + 1] === '\n' ? 2 : 1;
		const line = this.buffer.slice(0, index);
		this.buffer = this.buffer.slice(index + width);
		return line;
	}

	private acceptLine(line: string): CardstationStreamEvent | undefined {
		if (line === '') return this.dispatch();
		if (line.startsWith(':')) return undefined;
		const colon = line.indexOf(':');
		const field = colon === -1 ? line : line.slice(0, colon);
		let value = colon === -1 ? '' : line.slice(colon + 1);
		if (value.startsWith(' ')) value = value.slice(1);
		if (field === 'event') this.event = value;
		else if (field === 'data') this.data.push(value);
		return undefined;
	}

	private dispatch(): CardstationStreamEvent | undefined {
		const event = this.data.length
			? { event: this.event || 'message', data: this.data.join('\n') }
			: undefined;
		this.event = '';
		this.data = [];
		return event;
	}
}
