import { loadEnv, type ViteDevServer } from 'vite';
import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { attachCardstationWsProxy } from './ws-proxy.mjs';

const mockPath = (relativePath: string) => new URL(relativePath, import.meta.url).pathname;

const devDefaults = {
	APP_ORIGIN: 'http://localhost:5173',
	API_INTERNAL_URL: 'http://127.0.0.1:3001'
};

function devEnvironment(mode: string) {
	const loaded = loadEnv(mode, '.', '');
	for (const [name, fallback] of Object.entries(devDefaults)) {
		process.env[name] = process.env[name]?.trim() || loaded[name]?.trim() || fallback;
	}
	return {
		APP_ORIGIN: process.env.APP_ORIGIN!,
		API_INTERNAL_URL: process.env.API_INTERNAL_URL!
	};
}

export default defineConfig(({ mode, command }) => {
	const dev = command === 'serve' && !process.env.VITEST ? devEnvironment(mode) : undefined;
	return {
		envDir: '.',
		plugins: [
			tailwindcss(),
			sveltekit({
				preprocess: vitePreprocess(),
				adapter: adapter(),
				// The web hook checks form origins; the API validates proxied mutations.
				csrf: { trustedOrigins: ['*'] },
				env: { dir: '.' },
				paths: {
					origin:
						dev?.APP_ORIGIN ??
						(process.env.APP_ORIGIN?.trim() ||
							loadEnv(mode, '.', '').APP_ORIGIN?.trim() ||
							undefined)
				}
			}),
			...(dev
				? [
						{
							name: 'spellbook-cardstation-ws-proxy',
							configureServer(server: ViteDevServer) {
								if (server.httpServer)
									attachCardstationWsProxy(
										server.httpServer as Parameters<typeof attachCardstationWsProxy>[0],
										dev.API_INTERNAL_URL,
										{ passthrough: true }
									);
							}
						}
					]
				: [])
		],
		resolve: {
			alias: process.env.VITEST
				? [
						{
							find: '#lib/env/private.ts',
							replacement: mockPath('./tests/__mocks__/env-private.ts')
						}
					]
				: []
		},
		test: {
			environment: 'node',
			projects: [
				{
					extends: true,
					test: {
						name: 'performance',
						include: ['tests/browsing-performance.test.ts'],
						fileParallelism: false,
						testTimeout: 600_000,
						hookTimeout: 600_000
					}
				},
				{
					extends: true,
					test: {
						name: 'unit',
						include: ['tests/unit/**/*.test.ts']
					}
				}
			]
		}
	};
});
