import net from 'node:net';

export const CARDSTATION_WS_PATH = '/api/v1/mtg/cardstation/ws';

const FORWARDED_HEADERS = [
	'authorization',
	'sec-websocket-key',
	'sec-websocket-version',
	'sec-websocket-protocol',
	'sec-websocket-extensions',
	'user-agent'
];

/**
 * @param {import('node:stream').Duplex} socket
 * @param {number} status
 * @param {string} reason
 */
function reject(socket, status, reason) {
	if (!socket.destroyed) {
		socket.end(`HTTP/1.1 ${status} ${reason}\r\nConnection: close\r\n\r\n`);
	}
}

/** @param {string | string[] | undefined} value */
function sanitizeHeader(value) {
	const text = Array.isArray(value) ? value.join(', ') : value;
	if (typeof text !== 'string' || /[\r\n]/.test(text)) return null;
	return text;
}

/**
 * Forward WebSocket upgrades for `/api/v1/mtg/cardstation/ws` to the private API loopback.
 * @param {import('node:http').Server} server
 * @param {string} apiUrl
 * @param {{ passthrough?: boolean }} [options] Leave other upgrade paths to other listeners.
 */
export function attachCardstationWsProxy(server, apiUrl, { passthrough = false } = {}) {
	const target = new URL(apiUrl);
	const port = Number(target.port) || (target.protocol === 'https:' ? 443 : 80);
	const hostHeader = target.port ? `${target.hostname}:${target.port}` : target.hostname;

	server.on('upgrade', (req, socket, head) => {
		let pathname = '';
		try {
			pathname = new URL(req.url || '/', 'http://localhost').pathname;
		} catch {
			reject(socket, 400, 'Bad Request');
			return;
		}
		if (pathname !== CARDSTATION_WS_PATH) {
			if (!passthrough) reject(socket, 404, 'Not Found');
			return;
		}
		if (String(req.headers.upgrade || '').toLowerCase() !== 'websocket') {
			reject(socket, 400, 'Bad Request');
			return;
		}

		const lines = [
			`GET ${CARDSTATION_WS_PATH} HTTP/1.1`,
			`Host: ${hostHeader}`,
			'Upgrade: websocket',
			'Connection: Upgrade'
		];
		for (const name of FORWARDED_HEADERS) {
			const clean = sanitizeHeader(req.headers[name]);
			if (clean !== null) lines.push(`${name}: ${clean}`);
		}

		let connected = false;
		const upstream = net.connect(port, target.hostname, () => {
			connected = true;
			upstream.write(`${lines.join('\r\n')}\r\n\r\n`);
			if (head && head.length > 0) upstream.write(head);
			upstream.pipe(socket);
			socket.pipe(upstream);
		});

		const closeBoth = () => {
			if (!socket.destroyed) socket.destroy();
			if (!upstream.destroyed) upstream.destroy();
		};
		upstream.on('error', () => {
			if (!connected) reject(socket, 502, 'Bad Gateway');
			closeBoth();
		});
		socket.on('error', closeBoth);
		upstream.on('close', closeBoth);
		socket.on('close', closeBoth);
	});
}
