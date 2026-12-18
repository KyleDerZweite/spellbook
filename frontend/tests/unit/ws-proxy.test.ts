import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { attachCardstationWsProxy, CARDSTATION_WS_PATH } from '../../ws-proxy.mjs';

const servers: Array<http.Server | net.Server> = [];

afterEach(async () => {
	while (servers.length > 0) {
		const item = servers.pop()!;
		await new Promise<void>((resolve) => item.close(() => resolve()));
	}
});

function listen<T extends http.Server | net.Server>(server: T): Promise<number> {
	servers.push(server);
	return new Promise((resolve) => {
		server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
	});
}

function sendRaw(port: number, payload: string): Promise<string> {
	return new Promise((resolve, reject) => {
		const socket = net.connect(port, '127.0.0.1', () => socket.write(payload));
		let data = '';
		socket.setEncoding('utf8');
		socket.on('data', (chunk) => {
			data += chunk;
			if (data.includes('\r\n\r\n')) {
				socket.destroy();
				resolve(data);
			}
		});
		socket.on('end', () => resolve(data));
		socket.on('error', reject);
	});
}

describe('attachCardstationWsProxy', () => {
	it('forwards websocket upgrades on the Cardstation path to the private API', async () => {
		let received = '';
		const upstream = net.createServer((socket) => {
			socket.on('data', (chunk) => {
				received += chunk.toString('utf8');
				if (received.includes('\r\n\r\n')) {
					socket.end('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n\r\n');
				}
			});
		});
		const upstreamPort = await listen(upstream);
		const frontend = http.createServer((_req, res) => res.end('ok'));
		attachCardstationWsProxy(frontend, `http://127.0.0.1:${upstreamPort}`);
		const frontendPort = await listen(frontend);

		const response = await sendRaw(
			frontendPort,
			[
				`GET ${CARDSTATION_WS_PATH} HTTP/1.1`,
				'Host: example.test',
				'Upgrade: websocket',
				'Connection: Upgrade',
				'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
				'Sec-WebSocket-Version: 13',
				'Authorization: Bearer test-token',
				'X-Ignored: drop-me',
				'',
				''
			].join('\r\n')
		);

		expect(response).toContain('HTTP/1.1 101 Switching Protocols');
		expect(received).toContain(`GET ${CARDSTATION_WS_PATH} HTTP/1.1`);
		expect(received).toContain('authorization: Bearer test-token');
		expect(received).not.toContain('drop-me');
	});

	it('rejects non-Cardstation upgrade paths with 404', async () => {
		const frontend = http.createServer((_req, res) => res.end('ok'));
		attachCardstationWsProxy(frontend, 'http://127.0.0.1:1');
		const frontendPort = await listen(frontend);

		const response = await sendRaw(
			frontendPort,
			[
				'GET /api/v1/other HTTP/1.1',
				'Host: example.test',
				'Upgrade: websocket',
				'Connection: Upgrade',
				'',
				''
			].join('\r\n')
		);

		expect(response).toContain('HTTP/1.1 404 Not Found');
	});

	it('leaves other upgrade paths to later listeners when passthrough is enabled', async () => {
		const frontend = http.createServer((_req, res) => res.end('ok'));
		attachCardstationWsProxy(frontend, 'http://127.0.0.1:1', { passthrough: true });
		frontend.on('upgrade', (_req, socket) => {
			socket.end('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n\r\n');
		});
		const frontendPort = await listen(frontend);

		const response = await sendRaw(
			frontendPort,
			[
				'GET /?token=dev-hmr HTTP/1.1',
				'Host: example.test',
				'Upgrade: websocket',
				'Connection: Upgrade',
				'',
				''
			].join('\r\n')
		);

		expect(response).toContain('HTTP/1.1 101 Switching Protocols');
	});
});
