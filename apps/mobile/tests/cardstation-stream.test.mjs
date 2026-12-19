import assert from 'node:assert/strict';
import test from 'node:test';
import {
	CARDSTATION_HEARTBEAT_TIMEOUT_MS,
	CARDSTATION_RECONNECT_BASE_MS,
	CARDSTATION_RECONNECT_MAX_MS,
	SseParser,
	cardstationEventsPath,
	reconnectDelay,
	streamFailureAction
} from '../src/cardstation-stream.ts';

test('parses SSE state events across chunks and ignores comments and heartbeats', () => {
	const parser = new SseParser();
	assert.deepEqual(parser.push(': heartbeat\n\n'), []);
	assert.deepEqual(parser.push('event: state\ndata: {"a":'), []);
	assert.deepEqual(parser.push('1}\n'), []);
	assert.deepEqual(parser.push('\n: heartbeat\n\n'), [
		{ event: 'state', data: '{"a":1}' }
	]);
});

test('handles CRLF split across chunks and multiline data', () => {
	const parser = new SseParser();
	assert.deepEqual(parser.push('event: state\r'), []);
	assert.deepEqual(parser.push('\ndata: first\r\ndata: second\r\n\r\n'), [
		{ event: 'state', data: 'first\nsecond' }
	]);
	assert.deepEqual(parser.push('data: final'), []);
	assert.deepEqual(parser.end(), [{ event: 'message', data: 'final' }]);
});

test('retry delays are bounded, jittered and grow with attempts', () => {
	assert.equal(reconnectDelay(0, () => 0), Math.round(CARDSTATION_RECONNECT_BASE_MS * 0.75));
	assert.equal(reconnectDelay(0, () => 1), Math.round(CARDSTATION_RECONNECT_BASE_MS * 1.25));
	assert.equal(reconnectDelay(100, () => 1), Math.round(CARDSTATION_RECONNECT_MAX_MS * 1.25));
	assert.ok(reconnectDelay(2, () => 0.5) > reconnectDelay(0, () => 0.5));
	assert.ok(CARDSTATION_HEARTBEAT_TIMEOUT_MS >= 3 * 15_000);
});

test('stream failures map expired, terminal and retryable statuses', () => {
	assert.equal(streamFailureAction(401), 'expired');
	assert.equal(streamFailureAction(400), 'closed');
	assert.equal(streamFailureAction(403), 'closed');
	assert.equal(streamFailureAction(404), 'closed');
	assert.equal(streamFailureAction(503), 'retry');
	assert.equal(streamFailureAction(500), 'retry');
});

test('event path encodes the device id', () => {
	assert.equal(
		cardstationEventsPath('device/id'),
		'/api/v1/mtg/cardstation/devices/device%2Fid/events'
	);
});
