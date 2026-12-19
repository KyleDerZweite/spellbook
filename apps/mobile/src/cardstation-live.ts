import { useCallback, useEffect, useState } from 'react';
import type { CardstationDevice } from './cardstation';
import type { CardstationClient } from './cardstation-client';
import {
	CARDSTATION_HEARTBEAT_TIMEOUT_MS,
	SseParser,
	reconnectDelay,
	streamFailureAction,
	type CardstationLiveStatus
} from './cardstation-stream';

/** Subscribe to the selected device's SSE state stream with heartbeat watchdog and backoff. */
export function useCardstationLive(
	client: CardstationClient,
	deviceId: string | undefined,
	focused: boolean
) {
	const [device, setDevice] = useState<CardstationDevice>();
	const [status, setStatus] = useState<CardstationLiveStatus>('connecting');
	const [generation, setGeneration] = useState(0);
	const reconnect = useCallback(() => setGeneration((value) => value + 1), []);

	useEffect(() => {
		setDevice(undefined);
		setStatus('connecting');
		if (!focused || !deviceId) return;
		let cancelled = false;
		let attempt = 0;
		let retryTimer: ReturnType<typeof setTimeout> | undefined;
		let currentAttempt: AbortController | undefined;

		const scheduleRetry = () => {
			if (cancelled) return;
			setStatus('retrying');
			const delay = reconnectDelay(attempt);
			attempt += 1;
			retryTimer = setTimeout(() => void connect(), delay);
		};

		const connect = async () => {
			if (cancelled) return;
			const controller = new AbortController();
			currentAttempt = controller;
			let watchdog: ReturnType<typeof setTimeout> | undefined;
			const touch = () => {
				if (watchdog) clearTimeout(watchdog);
				watchdog = setTimeout(() => controller.abort(), CARDSTATION_HEARTBEAT_TIMEOUT_MS);
			};
			let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
			try {
				touch();
				const response = await client.events(deviceId, controller.signal);
				if (cancelled) return;
				if (!response.ok) {
					const action = streamFailureAction(response.status);
					if (response.body) await response.body.cancel().catch(() => undefined);
					if (action === 'retry') scheduleRetry();
					else setStatus('closed');
					return;
				}
				if (!response.body) {
					scheduleRetry();
					return;
				}
				reader = response.body.getReader();
				const decoder = new TextDecoder();
				const parser = new SseParser();
				while (!cancelled) {
					touch();
					const { done, value } = await reader.read();
					if (done) break;
					touch();
					if (!value) continue;
					for (const event of parser.push(decoder.decode(value, { stream: true }))) {
						if (event.event !== 'state') continue;
						let summary: CardstationDevice;
						try {
							summary = JSON.parse(event.data) as CardstationDevice;
						} catch {
							continue;
						}
						if (!summary || typeof summary !== 'object' || summary.deviceId !== deviceId)
							continue;
						if (cancelled) return;
						attempt = 0;
						setDevice(summary);
						setStatus('live');
					}
				}
				if (!cancelled) scheduleRetry();
			} catch {
				if (!cancelled) scheduleRetry();
			} finally {
				if (watchdog) clearTimeout(watchdog);
				if (reader) {
					try {
						await reader.cancel();
					} catch {
						// The stream may already be closed or aborted.
					}
				}
				controller.abort();
				if (currentAttempt === controller) currentAttempt = undefined;
			}
		};

		void connect();
		return () => {
			cancelled = true;
			if (retryTimer) clearTimeout(retryTimer);
			currentAttempt?.abort();
		};
	}, [client, deviceId, focused, generation]);

	return { device, status, reconnect };
}
