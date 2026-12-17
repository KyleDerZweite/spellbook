import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cleanEnv = { PATH: process.env.PATH, HOME: process.env.HOME };

function config(args, env = {}) {
	const directory = mkdtempSync(join(tmpdir(), 'spellbook-compose-'));
	try {
		cpSync(join(root, 'compose.yml'), join(directory, 'compose.yml'));
		const result = spawnSync('podman-compose', args, {
			cwd: directory,
			env: { ...cleanEnv, ...env },
			encoding: 'utf8'
		});
		assert.equal(result.status, 0, result.stderr);
		const parsed = spawnSync(
			'python3',
			['-c', 'import json,sys,yaml; print(json.dumps(yaml.safe_load(sys.stdin)))'],
			{ input: result.stdout, encoding: 'utf8' }
		);
		assert.equal(parsed.status, 0, parsed.stderr);
		return JSON.parse(parsed.stdout);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
}

test('public self-hosting has exactly one Compose file', () => {
	assert.deepEqual(
		readdirSync(root)
			.filter((name) => /^compose.*\.ya?ml$/.test(name))
			.sort(),
		['compose.yml']
	);
});

test('standalone Compose defaults to postgres, db-apply, api, state-worker and frontend', () => {
	const model = config(['-p', 'spellbook-selfhost', 'config']);
	assert.deepEqual(Object.keys(model.services).sort(), [
		'api',
		'db-apply',
		'frontend',
		'postgres',
		'state-worker'
	]);
	assert.equal(model.services.postgres.image, 'postgres:18.6');
	assert.equal(model.services.postgres.environment.POSTGRES_HOST_AUTH_METHOD, 'trust');
	assert.deepEqual(model.services.frontend.ports, ['127.0.0.1:3000:3000']);
	assert.deepEqual(model.services['db-apply'].command, ['/app/.venv/bin/spellbook-db', 'apply']);
	assert.equal(model.services.api.network_mode, 'service:frontend');
	assert.equal(model.services.api.environment.DEMO_MODE, 'false');
	for (const [name, service] of Object.entries(model.services)) {
		if (name !== 'frontend') assert.equal(service.ports, undefined);
	}
});

test('catalog and scan are opt-in profiles', () => {
	const model = config([
		'-p',
		'spellbook-selfhost',
		'--profile',
		'catalog',
		'--profile',
		'scan',
		'config'
	]);
	assert.deepEqual(Object.keys(model.services).sort(), [
		'api',
		'catalog',
		'db-apply',
		'frontend',
		'postgres',
		'scan',
		'state-worker'
	]);
	assert.deepEqual(model.services.catalog.profiles, ['catalog']);
	assert.deepEqual(model.services.scan.profiles, ['scan']);
	assert.equal(model.services.scan.ports, undefined);
});
