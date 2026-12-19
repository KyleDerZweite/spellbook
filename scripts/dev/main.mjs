import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
	closeSync,
	existsSync,
	mkdirSync,
	openSync,
	readFileSync,
	readdirSync,
	rmSync,
	writeFileSync
} from 'node:fs';
import net from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const localDir = join(root, '.local', 'dev');
const portsFile = join(localDir, 'ports.json');
const pidsFile = join(localDir, 'pids.json');
const schemaHashFile = join(localDir, 'schema.sha256');
const postgresDir = join(localDir, 'postgres');
const postgresData = join(postgresDir, 'data');
const postgresSocket = join(postgresDir, 'socket');
const logsDir = join(localDir, 'logs');
const SCHEMA_DIR = join(root, 'backend', 'schema');
const SERVER_SYNC_ARGS = [
	'sync',
	'--locked',
	'--package',
	'spellbook-api',
	'--package',
	'spellbook-state-worker',
	'--extra',
	'dev',
	'--python',
	'3.14.8'
];

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function readJson(path, fallback) {
	try {
		return JSON.parse(readFileSync(path, 'utf8'));
	} catch {
		return fallback;
	}
}

function writeJson(path, value) {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, JSON.stringify(value, null, '\t') + '\n');
}

function readPorts() {
	return readJson(portsFile, {});
}

function writePorts(ports) {
	writeJson(portsFile, ports);
}

function readPids() {
	return readJson(pidsFile, {});
}

function writePids(pids) {
	writeJson(pidsFile, pids);
}

function run(command, args, { cwd = root, env = process.env, capture = false } = {}) {
	const result = spawnSync(command, args, {
		cwd,
		env,
		encoding: 'utf8',
		stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit'
	});
	if (result.error) {
		throw new Error(`Could not run ${command}: ${result.error.message}`);
	}
	if (result.status !== 0) {
		const detail = capture ? (result.stderr || result.stdout || '').trim() : '';
		throw new Error(
			`${command} ${args.join(' ')} failed (exit ${result.signal || result.status})${detail ? `: ${detail}` : ''}`
		);
	}
	return result;
}

function requireBinary(name) {
	const result = spawnSync(name, ['--version'], { stdio: 'ignore' });
	if (result.error) {
		throw new Error(`${name} is required on PATH for native dev orchestration.`);
	}
}

function canListen(port) {
	return new Promise((done) => {
		const probe = net.createServer();
		probe.once('error', () => done(false));
		probe.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
			probe.close(() => done(true));
		});
	});
}

function ephemeralPort() {
	return new Promise((done, fail) => {
		const probe = net.createServer();
		probe.once('error', fail);
		probe.listen({ host: '127.0.0.1', port: 0, exclusive: true }, () => {
			const address = probe.address();
			const port = typeof address === 'object' && address ? address.port : 0;
			probe.close(() => (port ? done(port) : fail(new Error('No free loopback port.'))));
		});
	});
}

async function choosePort(preferred, used) {
	if (preferred && !used.has(preferred) && (await canListen(preferred))) return preferred;
	for (let attempt = 0; attempt < 100; attempt++) {
		const port = await ephemeralPort();
		if (!used.has(port)) return port;
	}
	throw new Error('Could not reserve a free loopback port.');
}

function pgStatus() {
	if (!existsSync(postgresData)) return false;
	const result = spawnSync('pg_ctl', ['-D', postgresData, 'status'], { stdio: 'ignore' });
	return result.status === 0;
}

function runningPostgresPort() {
	if (!pgStatus()) return undefined;
	const pidLines = readFileSync(join(postgresData, 'postmaster.pid'), 'utf8').trim().split('\n');
	const port = Number(pidLines[3]);
	return Number.isInteger(port) ? port : undefined;
}

async function ensurePostgres() {
	requireBinary('initdb');
	requireBinary('pg_ctl');
	mkdirSync(postgresDir, { recursive: true });
	if (pgStatus()) {
		const port = runningPostgresPort() ?? readPorts().postgres;
		if (!port) throw new Error('Running worktree PostgreSQL port is unavailable.');
		const ports = readPorts();
		if (ports.postgres !== port) writePorts({ ...ports, postgres: port });
		return { port, started: false };
	}
	const ports = readPorts();
	const port = await choosePort(ports.postgres ?? 5432, new Set());
	if (!existsSync(join(postgresData, 'PG_VERSION'))) {
		run('initdb', ['-D', postgresData, '-U', 'spellbook', '--auth=trust', '--encoding=UTF8']);
	}
	rmSync(postgresSocket, { recursive: true, force: true });
	mkdirSync(postgresSocket, { recursive: true });
	run('pg_ctl', [
		'-D',
		postgresData,
		'-l',
		join(postgresDir, 'postgres.log'),
		'-o',
		`-c listen_addresses=127.0.0.1 -p ${port} -c unix_socket_directories=${postgresSocket} -c timezone=UTC`,
		'-w',
		'start'
	]);
	writePorts({ ...ports, postgres: port });
	return { port, started: true };
}

function stopPostgres() {
	if (!pgStatus()) return;
	run('pg_ctl', ['-D', postgresData, '-m', 'fast', '-w', 'stop']);
}

function ensureLocalDatabase(port, name) {
	const common = ['-h', '127.0.0.1', '-p', String(port), '-U', 'spellbook', '-d', 'postgres'];
	const exists = spawnSync(
		'psql',
		[...common, '-Atc', `SELECT 1 FROM pg_database WHERE datname='${name}'`],
		{
			encoding: 'utf8'
		}
	);
	if (exists.error) throw new Error(`Could not run psql: ${exists.error.message}`);
	if (exists.status !== 0)
		throw new Error(`Could not inspect local PostgreSQL: ${exists.stderr.trim()}`);
	if (exists.stdout.trim() === '1') return;
	run('createdb', ['-h', '127.0.0.1', '-p', String(port), '-U', 'spellbook', name]);
}

function ensureRemoteDatabase(url) {
	const script = `import os, psycopg
from urllib.parse import urlsplit, urlunsplit
from psycopg import sql
url = os.environ['TARGET_DATABASE_URL']
parts = urlsplit(url)
name = parts.path.lstrip('/')
if not name:
    raise SystemExit('TARGET_DATABASE_URL must name a database')
maintenance = urlunsplit((parts.scheme, parts.netloc, '/postgres', '', ''))
with psycopg.connect(maintenance, autocommit=True, connect_timeout=10) as connection:
    found = connection.execute('SELECT 1 FROM pg_database WHERE datname=%s', (name,)).fetchone()
    if found is None:
        connection.execute(sql.SQL('CREATE DATABASE {}').format(sql.Identifier(name)))
`;
	run('uv', ['run', '--package', 'spellbook-api', '--no-sync', 'python', '-c', script], {
		env: { ...process.env, TARGET_DATABASE_URL: url }
	});
}

function schemaHash() {
	const files = readdirSync(SCHEMA_DIR)
		.filter((name) => name.endsWith('.sql'))
		.sort();
	const hash = createHash('sha256');
	for (const name of files) {
		hash.update(name);
		hash.update('\0');
		hash.update(readFileSync(join(SCHEMA_DIR, name)));
		hash.update('\0');
	}
	return hash.digest('hex');
}

function syncServerPackages() {
	run('uv', SERVER_SYNC_ARGS);
}

function syncIsolatedPackages(name, packageName) {
	const environment = {
		...process.env,
		UV_PROJECT_ENVIRONMENT: join(localDir, 'venvs', name)
	};
	run(
		'uv',
		['sync', '--locked', '--package', packageName, '--extra', 'dev', '--python', '3.14.8'],
		{ env: environment }
	);
	return environment;
}

function dbUrl(port, name) {
	return `postgres://spellbook@127.0.0.1:${port}/${name}`;
}

function withDatabaseName(url, name) {
	const parsed = new URL(url);
	parsed.pathname = '/' + name;
	return parsed.toString();
}

function databaseName(url) {
	return decodeURIComponent(new URL(url).pathname.slice(1));
}

function applySchema(url) {
	run('uv', ['run', '--package', 'spellbook-api', '--no-sync', 'spellbook-db', 'apply'], {
		env: { ...process.env, DATABASE_URL: url }
	});
}

function resetSchema(url) {
	run('uv', ['run', '--package', 'spellbook-api', '--no-sync', 'spellbook-db', 'reset', '--yes'], {
		env: { ...process.env, DATABASE_URL: url }
	});
}

function applyDevSchema(url) {
	const current = schemaHash();
	const stored = existsSync(schemaHashFile) ? readFileSync(schemaHashFile, 'utf8').trim() : '';
	if (stored && stored !== current) {
		console.error('Schema changed — run: just db-reset');
		return { changed: true };
	}
	applySchema(url);
	mkdirSync(localDir, { recursive: true });
	writeFileSync(schemaHashFile, current + '\n');
	return { changed: false };
}

function groupAlive(pid) {
	if (!pid) return false;
	try {
		process.kill(-pid, 0);
		return true;
	} catch {
		try {
			process.kill(pid, 0);
			return true;
		} catch {
			return false;
		}
	}
}

function startBackground(role, pids, command, args, env) {
	mkdirSync(logsDir, { recursive: true });
	const logPath = join(logsDir, `${role}.log`);
	const fd = openSync(logPath, 'w');
	const child = spawn(command, args, {
		cwd: root,
		env,
		detached: true,
		stdio: ['ignore', fd, fd]
	});
	closeSync(fd);
	child.on('error', () => {});
	if (!child.pid) throw new Error(`Could not start ${role}.`);
	child.unref();
	pids[role] = child.pid;
	writePids(pids);
	return child.pid;
}

function logTail(role) {
	try {
		const text = readFileSync(join(logsDir, `${role}.log`), 'utf8');
		return text.trimEnd().split('\n').slice(-25).join('\n');
	} catch {
		return '';
	}
}

function stopProcessGroup(role, pid) {
	if (!groupAlive(pid)) return false;
	try {
		process.kill(-pid, 'SIGTERM');
	} catch {
		try {
			process.kill(pid, 'SIGTERM');
		} catch {
			return false;
		}
	}
	const deadline = Date.now() + 8000;
	while (Date.now() < deadline && groupAlive(pid)) {
		Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150);
	}
	if (groupAlive(pid)) {
		console.error(`${role} did not stop after SIGTERM; leaving it running.`);
		return false;
	}
	return true;
}

async function waitHttp(role, url, pid, timeoutMs = 30000) {
	const deadline = Date.now() + timeoutMs;
	while (Date.now() < deadline) {
		if (pid && !groupAlive(pid)) {
			const tail = logTail(role);
			throw new Error(`${role} exited before becoming ready.${tail ? `\n${tail}` : ''}`);
		}
		try {
			const response = await fetch(url, {
				redirect: 'follow',
				signal: AbortSignal.timeout(1500)
			});
			if (response.status < 500) return;
		} catch {
			/* Retry until ready. */
		}
		await sleep(200);
	}
	const tail = logTail(role);
	throw new Error(`${role} did not become ready at ${url}.${tail ? `\n${tail}` : ''}`);
}

function parseOptions(args) {
	const options = { catalog: false, scan: false, demo: false };
	for (const arg of args) {
		if (arg === '--catalog') options.catalog = true;
		else if (arg === '--scan') options.scan = true;
		else if (arg === '--demo') options.demo = true;
		else throw new Error(`Unknown development option: ${arg}`);
	}
	return options;
}

async function startStack({ backendOnly, args }) {
	const options = parseOptions(args);
	for (const binary of ['uv', 'pnpm', 'node']) requireBinary(binary);
	const pids = readPids();
	const pg = await ensurePostgres();
	syncServerPackages();
	const used = new Set([pg.port]);
	const ports = readPorts();
	const apiPort = pids.api && groupAlive(pids.api) ? ports.api : await choosePort(3001, used);
	used.add(apiPort);
	const webPort =
		pids.frontend && groupAlive(pids.frontend) ? ports.web : await choosePort(3000, used);
	used.add(webPort);
	const scanPort = pids.scan && groupAlive(pids.scan) ? ports.scan : await choosePort(8080, used);
	used.add(scanPort);
	const nextPorts = { ...ports, postgres: pg.port, api: apiPort, web: webPort, scan: scanPort };
	writePorts(nextPorts);

	const database = options.demo ? 'spellbook_dev_demo' : 'spellbook_dev';
	ensureLocalDatabase(pg.port, database);
	const databaseUrl = dbUrl(pg.port, database);
	const schema = applyDevSchema(databaseUrl);
	if (options.demo && !schema.changed) {
		run('uv', ['run', '--package', 'spellbook-api', '--no-sync', 'spellbook-demo-seed'], {
			env: { ...process.env, DATABASE_URL: databaseUrl }
		});
	}
	const webOrigin = `http://127.0.0.1:${webPort}`;
	const apiUrl = `http://127.0.0.1:${apiPort}`;
	if (!pids.api || !groupAlive(pids.api)) {
		const apiEnv = {
			...process.env,
			APP_ORIGIN: webOrigin,
			API_HOST: '127.0.0.1',
			API_PORT: String(apiPort),
			API_TRUSTED_PROXY_ADDRESSES: '127.0.0.1,::1',
			DATABASE_URL: databaseUrl,
			SCAN_WORKER_URL: `http://127.0.0.1:${scanPort}`,
			DEMO_MODE: options.demo ? 'true' : 'false',
			DEMO_LOGIN_ENABLED: options.demo ? 'true' : 'false',
			VALUE_HISTORY_TIMEZONE: process.env.VALUE_HISTORY_TIMEZONE || 'Europe/Berlin'
		};
		startBackground(
			'api',
			pids,
			'uv',
			[
				'run',
				'--package',
				'spellbook-api',
				'--no-sync',
				'watchfiles',
				'--filter',
				'python',
				'spellbook-api',
				'backend/api/src',
				'backend/core/src'
			],
			apiEnv
		);
	}
	if (!pids.state || !groupAlive(pids.state)) {
		const stateEnv = {
			...process.env,
			DATABASE_URL: databaseUrl,
			DEMO_MODE: options.demo ? 'true' : 'false',
			VALUE_HISTORY_ENABLED: process.env.VALUE_HISTORY_ENABLED || 'true',
			VALUE_HISTORY_TIMEZONE: process.env.VALUE_HISTORY_TIMEZONE || 'Europe/Berlin'
		};
		startBackground(
			'state',
			pids,
			'uv',
			[
				'run',
				'--package',
				'spellbook-state-worker',
				'--no-sync',
				'watchfiles',
				'--filter',
				'python',
				'spellbook-state-worker',
				'backend/workers/state/src',
				'backend/core/src'
			],
			stateEnv
		);
	}
	if (options.catalog && (!pids.catalog || !groupAlive(pids.catalog))) {
		const catalogEnv = syncIsolatedPackages('catalog', 'spellbook-worker');
		startBackground(
			'catalog',
			pids,
			'uv',
			['run', '--package', 'spellbook-worker', '--no-sync', 'python', '-m', 'worker.main'],
			{
				...catalogEnv,
				DATABASE_URL: databaseUrl,
				WORKER_DATA_DIR: process.env.WORKER_DATA_DIR || join(localDir, 'catalog')
			}
		);
	}
	if (options.scan && (!pids.scan || !groupAlive(pids.scan))) {
		const scanEnv = syncIsolatedPackages('scan', 'spellbook-scan-worker');
		startBackground(
			'scan',
			pids,
			'uv',
			[
				'run',
				'--package',
				'spellbook-scan-worker',
				'--no-sync',
				'uvicorn',
				'scan_worker.main:app',
				'--host',
				'127.0.0.1',
				'--port',
				String(scanPort)
			],
			scanEnv
		);
	}
	if (!backendOnly && (!pids.frontend || !groupAlive(pids.frontend))) {
		startBackground(
			'frontend',
			pids,
			'pnpm',
			[
				'--dir',
				'frontend',
				'exec',
				'vite',
				'dev',
				'--host',
				'127.0.0.1',
				'--port',
				String(webPort),
				'--strictPort'
			],
			{
				...process.env,
				APP_ORIGIN: webOrigin,
				API_INTERNAL_URL: apiUrl,
				DEMO_MODE: options.demo ? 'true' : 'false',
				DEMO_LOGIN_ENABLED: options.demo ? 'true' : 'false'
			}
		);
	}

	await waitHttp('api', `${apiUrl}/openapi.json`, pids.api);
	await sleep(400);
	if (!groupAlive(pids.state)) {
		throw new Error(`state worker exited during startup.\n${logTail('state')}`);
	}
	if (!backendOnly) await waitHttp('frontend', `${webOrigin}/`, pids.frontend);
	console.log(`API: ${apiUrl}`);
	console.log(`Web: ${webOrigin}`);
	console.log(`Database: ${databaseUrl}`);
	console.log(`Logs: ${logsDir}`);
}

async function stopStack() {
	const pids = readPids();
	for (const role of ['frontend', 'api', 'state', 'catalog', 'scan']) {
		if (pids[role]) stopProcessGroup(role, pids[role]);
	}
	rmSync(pidsFile, { force: true });
	stopPostgres();
	console.log('Stopped worktree development processes.');
}

function localDatabaseExists(port, name) {
	const result = spawnSync(
		'psql',
		[
			'-h',
			'127.0.0.1',
			'-p',
			String(port),
			'-U',
			'spellbook',
			'-d',
			'postgres',
			'-Atc',
			`SELECT 1 FROM pg_database WHERE datname='${name}'`
		],
		{ encoding: 'utf8' }
	);
	return result.status === 0 && result.stdout.trim() === '1';
}

async function resetDatabase(args) {
	for (const arg of args) {
		if (arg !== '--demo') throw new Error(`Unknown database reset option: ${arg}`);
	}
	for (const binary of ['uv', 'pg_ctl', 'initdb']) requireBinary(binary);
	const pg = await ensurePostgres();
	syncServerPackages();
	ensureLocalDatabase(pg.port, 'spellbook_dev');
	resetSchema(dbUrl(pg.port, 'spellbook_dev'));
	const resetDemo = args.includes('--demo') || localDatabaseExists(pg.port, 'spellbook_dev_demo');
	if (resetDemo) {
		ensureLocalDatabase(pg.port, 'spellbook_dev_demo');
		resetSchema(dbUrl(pg.port, 'spellbook_dev_demo'));
	}
	mkdirSync(localDir, { recursive: true });
	writeFileSync(schemaHashFile, schemaHash() + '\n');
	console.log(
		resetDemo
			? 'Reset spellbook_dev and spellbook_dev_demo schemas.'
			: 'Reset spellbook_dev schema.'
	);
}

function testEnvironment(baseUrl, extra = {}) {
	return {
		...process.env,
		DATABASE_URL: baseUrl,
		TEST_DATABASE_URL: baseUrl,
		APP_ORIGIN: 'http://127.0.0.1:5191',
		TEST_HTTP_PORT: '5191',
		TEST_API_PORT: '5193',
		...extra
	};
}

async function runFrontendTests(baseUrl) {
	const usedPorts = new Set();
	const scanPort = await choosePort(5227, usedPorts);
	usedPorts.add(scanPort);
	const httpPort = await choosePort(5191, usedPorts);
	usedPorts.add(httpPort);
	const apiPort = await choosePort(5193, usedPorts);
	const scanEnv = syncIsolatedPackages('scan', 'spellbook-scan-worker');
	mkdirSync(logsDir, { recursive: true });
	const scanLogPath = join(logsDir, 'test-scan.log');
	const scanFd = openSync(scanLogPath, 'w');
	const scanWorker = spawn(
		'uv',
		[
			'run',
			'--package',
			'spellbook-scan-worker',
			'--no-sync',
			'uvicorn',
			'scan_worker.main:app',
			'--host',
			'127.0.0.1',
			'--port',
			String(scanPort)
		],
		{ cwd: root, env: scanEnv, stdio: ['ignore', scanFd, scanFd] }
	);
	closeSync(scanFd);
	try {
		const env = testEnvironment(baseUrl, {
			APP_ORIGIN: `http://127.0.0.1:${httpPort}`,
			TEST_HTTP_PORT: String(httpPort),
			TEST_API_PORT: String(apiPort),
			SCAN_WORKER_URL: `http://127.0.0.1:${scanPort}`
		});
		const deadline = Date.now() + 20000;
		let ready = false;
		while (Date.now() < deadline) {
			if (scanWorker.exitCode !== null) throw new Error('Scan worker exited before tests.');
			try {
				const response = await fetch(`http://127.0.0.1:${scanPort}/health`, {
					signal: AbortSignal.timeout(1000)
				});
				if (response.status === 200) {
					ready = true;
					break;
				}
			} catch {
				/* Retry. */
			}
			await sleep(200);
		}
		if (!ready) throw new Error('Scan worker did not become ready for frontend tests.');
		run('pnpm', ['--dir', 'frontend', 'build'], { env });
		run('pnpm', ['--dir', 'frontend', 'test:http'], { env });
		run('pnpm', ['--dir', 'frontend', 'test:scan'], { env });
		run('pnpm', ['--dir', 'frontend', 'test:sync'], { env });
	} finally {
		if (scanWorker.exitCode === null) {
			scanWorker.kill('SIGTERM');
			await new Promise((done) => {
				const timer = setTimeout(done, 10000);
				scanWorker.once('exit', () => {
					clearTimeout(timer);
					done();
				});
			});
		}
	}
}

async function testDatabase() {
	for (const binary of ['uv', 'pnpm', 'node']) requireBinary(binary);
	let baseUrl = process.env.TEST_DATABASE_URL;
	let local;
	if (!baseUrl) {
		const pg = await ensurePostgres();
		ensureLocalDatabase(pg.port, 'spellbook_test');
		baseUrl = dbUrl(pg.port, 'spellbook_test');
		local = pg;
	}
	syncServerPackages();
	if (!local) ensureRemoteDatabase(baseUrl);
	resetSchema(baseUrl);
	const baseName = databaseName(baseUrl);
	const demoUrl =
		baseName.endsWith('_demo') || baseName.endsWith('_design')
			? baseUrl
			: withDatabaseName(baseUrl, `${baseName}_demo`);
	if (demoUrl !== baseUrl) ensureRemoteDatabase(demoUrl);
	resetSchema(demoUrl);

	try {
		const baseEnv = testEnvironment(baseUrl);
		const demoEnv = testEnvironment(demoUrl);
		run(
			'uv',
			[
				'run',
				'--package',
				'spellbook-core',
				'--no-sync',
				'pytest',
				'-q',
				'tests',
				'--ignore=tests/test_operators_postgres.py'
			],
			{ cwd: join(root, 'backend/core'), env: baseEnv }
		);
		resetSchema(demoUrl);
		run(
			'uv',
			[
				'run',
				'--package',
				'spellbook-core',
				'--no-sync',
				'pytest',
				'-q',
				'tests/test_operators_postgres.py'
			],
			{ cwd: join(root, 'backend/core'), env: demoEnv }
		);
		run(
			'uv',
			[
				'run',
				'--package',
				'spellbook-api',
				'--no-sync',
				'pytest',
				'-q',
				'tests',
				'--ignore=tests/test_operator_cli.py'
			],
			{ cwd: join(root, 'backend/api'), env: baseEnv }
		);
		resetSchema(demoUrl);
		run(
			'uv',
			[
				'run',
				'--package',
				'spellbook-api',
				'--no-sync',
				'pytest',
				'-q',
				'tests/test_operator_cli.py'
			],
			{ cwd: join(root, 'backend/api'), env: demoEnv }
		);
		run('uv', ['run', '--package', 'spellbook-state-worker', '--no-sync', 'pytest', '-q'], {
			cwd: join(root, 'backend/workers/state'),
			env: baseEnv
		});
		const catalogEnv = syncIsolatedPackages('catalog', 'spellbook-worker');
		run('uv', ['run', '--package', 'spellbook-worker', '--no-sync', 'pytest', '-q'], {
			cwd: join(root, 'backend/workers/catalog'),
			env: { ...catalogEnv, ...baseEnv }
		});
		const scanEnv = syncIsolatedPackages('scan', 'spellbook-scan-worker');
		run('uv', ['run', '--package', 'spellbook-scan-worker', '--no-sync', 'pytest', '-q'], {
			cwd: join(root, 'backend/workers/scan'),
			env: { ...scanEnv, ...baseEnv }
		});
		resetSchema(baseUrl);
		await runFrontendTests(baseUrl);
	} finally {
		if (local?.started) stopPostgres();
	}
}

async function main() {
	const [command, ...args] = process.argv.slice(2);
	if (command === 'dev') await startStack({ backendOnly: false, args });
	else if (command === 'dev-backend') await startStack({ backendOnly: true, args });
	else if (command === 'dev-stop') await stopStack();
	else if (command === 'db-reset') await resetDatabase(args);
	else if (command === 'test-db') await testDatabase();
	else throw new Error('Usage: scripts/dev/main.mjs dev|dev-backend|dev-stop|db-reset|test-db');
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});
