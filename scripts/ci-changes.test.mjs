import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
	mkdtempSync,
	mkdirSync,
	writeFileSync,
	renameSync,
	rmSync,
	readFileSync,
	readdirSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { classifyPaths, selectChecks } from './ci-changes.mjs';
import { entries } from './ci-checks.mjs';

const app = {
	application: true,
	worker: false,
	scan_worker: false,
	python_backend: false,
	state_worker: false,
	mobile: false
};
const all = {
	application: true,
	worker: true,
	scan_worker: true,
	python_backend: true,
	state_worker: true,
	mobile: true
};
const none = {
	application: false,
	worker: false,
	scan_worker: false,
	python_backend: false,
	state_worker: false,
	mobile: false
};

// Each command of a ci-checks entry as `<working directory>: <command>`.
const commands = (entry, scopes = all) =>
	entries[entry](scopes).flatMap(({ cwd, run }) => run.map((command) => `${cwd}: ${command}`));
const workflow = (name) =>
	readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8');
const triggers = (source) => source.match(/^on:\n((?:[ \t].*\n|\n)+)/m)?.[1].trim();
// Inspect the owning job rather than count commands across unrelated packages.
const job = (source, id) => {
	const section = source.split(new RegExp(`^  ${id}:\\s*$`, 'm'))[1];
	assert.ok(section, id);
	return section.split(/^  [\w-]+:\s*$/m)[0];
};

test('application integration runs only on dispatch and keeps its complete commands', () => {
	const integration = workflow('application-integration.yml');
	assert.equal(triggers(integration), 'workflow_dispatch:');
	assert.doesNotMatch(integration, /^concurrency:|^    (needs|if):|continue-on-error:/m);
	assert.match(integration, /image: postgres:18\.6-bookworm/);
	assert.match(integration, /run: pnpm --dir \.\. setup:python/);
	assert.match(
		integration,
		/uv run --project \.\.\/backend\/workers\/scan --no-sync uvicorn scan_worker\.main:app/
	);
	for (const command of ['--dir .. db:migrate', 'test:http', 'test:scan', 'test:sync'])
		assert.ok(integration.includes(`- run: pnpm ${command}\n`), command);
	assert.match(
		integration,
		/run: \.venv\/bin\/python -m pytest \.\.\/core\/tests\/test_decks_postgres\.py\n/
	);
	assert.doesNotMatch(integration, /SCAN_STORAGE_DRIVER|SCAN_LOCAL_STORAGE_DIR/);
	assert.match(integration, /run: pnpm --dir \.\. build/);
	assert.match(integration, /APP_ORIGIN: http:\/\/127\.0\.0\.1:5191/);
	assert.match(integration, /name: Stop the owned Scan worker\n\s+if: always\(\)/);
});

test('automatic CI runs only the five scoped jobs', () => {
	const source = workflow('ci.yml');
	const script = readFileSync(new URL('./ci-checks.mjs', import.meta.url), 'utf8');
	assert.match(triggers(source), /^\s*push:/m);
	assert.match(triggers(source), /branches: \[main\]/);
	assert.match(triggers(source), /^\s*pull_request:/m);
	assert.match(triggers(source), /^\s*workflow_dispatch:/m);
	for (const text of [source, script]) {
		assert.doesNotMatch(text, /continue-on-error:/);
		assert.doesNotMatch(
			text,
			/uvicorn|test:(integration|http|scan|sync)|workflow_call|workflow_run|dispatches|gh workflow run/
		);
	}
	assert.deepEqual(
		[...source.matchAll(/^    name: (.+)$/gm)].map(([, name]) => name),
		['CI Scope', 'Application Checks', 'Python API/Core', 'Python Workers', 'Mobile App']
	);
	assert.deepEqual(
		[...source.split(/^jobs:\n/m)[1].matchAll(/^  ([\w-]+):$/gm)].map(([, id]) => id),
		['changes', 'frontend-lint-unit', 'python-backend', 'worker-tests', 'mobile']
	);
	const scope = job(source, 'changes');
	assert.match(scope, /run: node scripts\/ci-checks.mjs scope\n/);
	assert.match(scope, /run: node scripts\/ci-changes.mjs/);
	assert.ok(commands('scope').includes('.: node --test scripts/ci-changes.test.mjs'));
	const application = job(source, 'frontend-lint-unit');
	assert.match(application, /needs: changes/);
	assert.match(application, /if: needs.changes.outputs.application == 'true'/);
	assert.match(
		application,
		/run: pipx install podman-compose==[\d.]+\n\s+- run: node scripts\/ci-checks.mjs application\n/
	);
	for (const command of [
		'lint',
		'--dir .. check:boundaries',
		'test:unit',
		'--dir .. test:tooling',
		'--dir .. test:contracts',
		'--dir .. test:compose'
	])
		assert.ok(commands('application').includes(`frontend: pnpm ${command}`), command);
	assert.ok(commands('application').includes('.: pnpm --dir frontend check'));
	assert.ok(!commands('application').some((command) => /: pnpm check$/.test(command)));
	for (const key of [
		'application',
		'worker',
		'scan_worker',
		'python_backend',
		'state_worker',
		'mobile'
	])
		assert.ok(scope.includes(`${key}: \${{ steps.scope.outputs.${key} }}`), key);
	assert.match(
		source,
		/if: needs.changes.outputs.worker == 'true' \|\| needs.changes.outputs.scan_worker == 'true'/
	);
	assert.match(
		source,
		/image: \$\{\{ needs.changes.outputs.worker == 'true' && 'postgres:18\.6-bookworm' \|\| '' }}/
	);
	for (const [id, entry] of [
		['python-backend', 'python-backend'],
		['worker-tests', 'workers']
	])
		assert.ok(
			job(source, id).includes(
				`run: node scripts/ci-checks.mjs ${entry}\n        env:\n          CI_SCOPE: \${{ toJSON(needs.changes.outputs) }}\n`
			),
			id
		);
	for (const [entry, directory, mypy] of [
		['python-backend', 'backend/core', true],
		['python-backend', 'backend/api', true],
		['python-backend', 'backend/workers/state', true],
		['workers', 'backend/workers/catalog', false],
		['workers', 'backend/workers/scan', false]
	]) {
		const checks = commands(entry).filter((command) => command.startsWith(`${directory}: `));
		for (const command of [
			'uv lock --check',
			'uv sync --frozen',
			'uv run --no-sync ruff check',
			'uv run --no-sync ruff format --check',
			'uv build',
			'uv run --no-sync pytest'
		])
			assert.ok(
				checks.some((check) => check.includes(command)),
				`${directory}: ${command}`
			);
		if (mypy)
			assert.ok(
				checks.some((check) => check.includes('uv run --no-sync mypy')),
				directory
			);
	}
	const without = (scope) => ({ ...all, [scope]: false });
	for (const [entry, scope, directory] of [
		['python-backend', 'state_worker', 'backend/workers/state'],
		['workers', 'worker', 'backend/workers/catalog'],
		['workers', 'scan_worker', 'backend/workers/scan']
	])
		assert.ok(
			!commands(entry, without(scope)).some((command) => command.startsWith(directory)),
			scope
		);
	assert.throws(() => entries.workers(), /CI_SCOPE/);
	const mobile = job(source, 'mobile');
	assert.match(mobile, /if: needs.changes.outputs.mobile == 'true'/);
	assert.match(mobile, /node-version-file: frontend\/.node-version/);
	assert.match(mobile, /run: node scripts\/ci-checks.mjs mobile\n/);
	assert.deepEqual(commands('mobile'), [
		'apps/mobile: npm ci',
		'apps/mobile: node --test scripts/set-release-version.test.mjs',
		'apps/mobile: npm run generate:api -- --check',
		'apps/mobile: npm run typecheck',
		'apps/mobile: npm run export'
	]);
});

test('lint only formats while tooling owns the Node boundary fixtures', () => {
	const manifest = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
	const frontend = manifest('../frontend/package.json').scripts;
	const lint = frontend.lint.trim().split(/\s+/);
	assert.equal(lint[0], 'prettier');
	assert.ok(lint.includes('--check'));
	assert.ok(!lint.includes('--write'));
	assert.doesNotMatch(frontend.lint, /[;&|`$\r\n]/);
	for (const [option, value] of [
		['--ignore-path', '../.gitignore'],
		['--ignore-path', '../.prettierignore'],
		['--config', '.prettierrc']
	])
		assert.ok(lint.some((argument, index) => argument === option && lint[index + 1] === value));
	for (const path of [
		'.',
		'../backend',
		'../contracts',
		'../scripts',
		'../package.json',
		'../.github/workflows/ci.yml'
	])
		assert.ok(lint.includes(path), path);
	const tooling = manifest('../package.json').scripts['test:tooling'];
	assert.doesNotMatch(tooling, /ci-changes\.test\.mjs/);
	for (const file of ['check-boundaries', 'python', 'packaging'])
		assert.ok(tooling.includes(`scripts/${file}.test.mjs`), file);
});

test('only automatic runs cancel superseded work and every job has a bounded timeout', () => {
	const source = workflow('ci.yml');
	assert.match(
		source,
		/group: \$\{\{ github.workflow }}-\$\{\{ github.event.pull_request.number \|\| \(github.event_name == 'push' && github.ref\) \|\| github.run_id }}/
	);
	assert.match(
		source,
		/cancel-in-progress: \$\{\{ github.event_name == 'pull_request' \|\| github.event_name == 'push' }}/
	);
	const directory = new URL('../.github/workflows/', import.meta.url);
	for (const name of readdirSync(directory).filter((name) => name.endsWith('.yml'))) {
		const text = workflow(name);
		const jobs = text.split(/^jobs:\n/m)[1];
		assert.ok(jobs, name);
		const timeouts = [...jobs.matchAll(/^    timeout-minutes: (\d+)$/gm)];
		const ids = [...jobs.matchAll(/^  ([\w-]+):\n/gm)].map(([, id]) => id);
		// A job calling a reusable workflow cannot set a timeout; the called jobs carry their own.
		const callers = ids.filter((id) => /^    uses: /m.test(job(text, id)));
		assert.equal(timeouts.length, ids.length - callers.length, name);
		assert.ok(
			timeouts.every(([, minutes]) => Number(minutes) > 0 && Number(minutes) <= 30),
			name
		);
		if (/test:(integration|http|scan|sync)|uvicorn/.test(text))
			assert.equal(triggers(text), 'workflow_dispatch:', name);
	}
});

test('manual integration migrates a separate disposable database for guarded operators', () => {
	const integration = job(workflow('application-integration.yml'), 'frontend-integration');
	const target = 'spellbook_operators_demo';
	const url = `postgres://postgres:postgres@localhost:5432/${target}`;
	const create = integration.indexOf(`createdb -U postgres ${target}`);
	const migrate = integration.indexOf('name: Migrate the operator test database');
	const operators = integration.indexOf('name: Python operator PostgreSQL checks');
	assert.ok(create >= 0 && create < migrate && migrate < operators);
	assert.ok(integration.slice(migrate, operators).includes(`\n          DATABASE_URL: ${url}\n`));
	assert.ok(integration.slice(migrate, operators).includes('run: pnpm --dir .. db:migrate'));
	const step = integration.slice(operators).split('\n      - ')[0];
	assert.ok(step.includes(`TEST_DATABASE_URL: ${url}`));
	assert.ok(step.includes(`SPELLBOOK_OPERATORS_NATIVE_DATABASE: ${target}`));
	assert.match(step, /working-directory: backend\/api/);
	assert.match(
		step,
		/run: \.venv\/bin\/python -m pytest \.\.\/core\/tests\/test_operators_postgres\.py/
	);
	assert.doesNotMatch(workflow('ci.yml'), /test_operators_postgres|application-integration/);
});

test('Images publishes only version tags after green main push CI, then moves release', () => {
	const source = workflow('images.yml');
	assert.equal(triggers(source), "push:\n    tags: ['v*']");
	assert.doesNotMatch(source, /workflow_run\b|:main\b|^  promote:/m);
	const verify = job(source, 'verify');
	assert.match(verify, /\^v\[0-9A-Za-z\._-\]\{1,127\}\$/);
	assert.match(verify, /releases\/tags\/\$GITHUB_REF_NAME/);
	assert.match(
		verify,
		/actions\/workflows\/ci\.yml\/runs\?head_sha=\$GITHUB_SHA&event=push&branch=main&per_page=1/
	);
	const publish = job(source, 'publish');
	assert.match(publish, /^    needs: verify$/m);
	for (const name of ['api', 'state-worker', 'worker', 'scan-worker', 'frontend'])
		assert.match(publish, new RegExp(`name: ${name},`));
	assert.match(publish, /docker push "\$IMAGE:\$GITHUB_REF_NAME"/);
	assert.doesNotMatch(publish, /docker push "\$IMAGE:sha-\$SHA"/);
	const release = job(source, 'release');
	assert.match(release, /^    needs: publish$/m);
	assert.match(release, /group: images-promote-release\n\s+queue: max/);
	assert.match(
		release,
		/docker buildx imagetools create --tag "\$image:sha-\$GITHUB_SHA" --tag "\$image:release" "\$image:\$GITHUB_REF_NAME"/
	);
	const steps = ['Require published images', 'Create release', 'Point release'];
	const order = steps.map((step) => release.indexOf(`name: ${step}`));
	assert.ok(order.every((index, i) => index >= 0 && (i === 0 || index > order[i - 1])));
});

test('source changes select their consumers, including SQL and Scan cross-project consumers', () => {
	for (const path of [
		'frontend/src/page.svelte',
		'backend/src/auth.ts',
		'scripts/check-client.mjs'
	])
		assert.deepEqual(classifyPaths([path]), app);
	assert.deepEqual(classifyPaths(['worker/src/worker/main.py']), {
		...none,
		worker: true
	});
	assert.deepEqual(classifyPaths(['scan-worker/uv.lock']), {
		...app,
		scan_worker: true
	});
	assert.deepEqual(classifyPaths(['frontend/drizzle/0024.sql']), {
		...app,
		worker: true,
		python_backend: true,
		state_worker: true
	});
	assert.deepEqual(classifyPaths(['frontend/drizzle/meta/_journal.json']), {
		...app,
		worker: true,
		python_backend: true,
		state_worker: true
	});
	assert.deepEqual(classifyPaths(['worker/uv.lock', 'scan-worker/tests/test_scan.py']), {
		...all,
		python_backend: false,
		state_worker: false,
		mobile: false
	});
	assert.deepEqual(classifyPaths(['apps/mobile/src/api.ts', 'apps/mobile/package-lock.json']), {
		...none,
		mobile: true
	});
	assert.deepEqual(classifyPaths(['contracts/openapi.json']), {
		...app,
		python_backend: true,
		mobile: true
	});
	assert.deepEqual(classifyPaths(['contracts/README.md', 'apps/mobile/README.md']), none);
});

test('shared workflow/toolchain and unknown files select every automatic suite', () => {
	for (const path of [
		'.github/workflows/ci.yml',
		'scripts/ci-changes.mjs',
		'scripts/ci-changes.test.mjs',
		'scripts/ci-checks.mjs',
		'.dockerignore',
		'.prettierignore',
		'compose.prod.yml',
		'new-package/source.ts'
	])
		assert.deepEqual(classifyPaths([path]), all, path);
});

test('known documentation avoids runtime suites without hiding mixed source changes', () => {
	const docs = [
		'docs/operations/02_verification_and_ci.md',
		'README.md',
		'AGENTS.md',
		'worker/README.md',
		'LICENSE'
	];
	assert.deepEqual(classifyPaths(docs), none);
	assert.deepEqual(classifyPaths([...docs, 'frontend/tests/unit/deck.test.ts']), app);
});

test('manual/unknown events and missing or invalid comparisons run all automatic suites', () => {
	for (const eventName of ['push', 'workflow_dispatch', 'unexpected', undefined])
		assert.deepEqual(selectChecks({ eventName }), all);
	for (const base of [undefined, '', 'bad', '--output=/tmp/untrusted'])
		assert.deepEqual(selectChecks({ eventName: 'pull_request', base, head: 'a'.repeat(40) }), all);
	assert.deepEqual(
		selectChecks({
			eventName: 'pull_request',
			base: 'a'.repeat(40),
			head: 'b'.repeat(40),
			cwd: tmpdir()
		}),
		all
	);
});

function repository(run) {
	const cwd = mkdtempSync(join(tmpdir(), 'spellbook-ci-'));
	const git = (...args) =>
		execFileSync('git', args, {
			cwd,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe']
		}).trim();
	const write = (path, content = 'fixture\n') => {
		mkdirSync(join(cwd, path, '..'), { recursive: true });
		writeFileSync(join(cwd, path), content);
	};
	const commit = () => {
		git('add', '-A');
		git(
			'-c',
			'user.name=CI test',
			'-c',
			'user.email=ci@example.invalid',
			'commit',
			'-qm',
			'fixture'
		);
		return git('rev-parse', 'HEAD');
	};
	try {
		git('init', '-q');
		run({ cwd, git, write, commit });
	} finally {
		rmSync(cwd, { recursive: true, force: true });
	}
}

test('real Git renames expose the deleted source and preserve NUL-delimited filenames', () => {
	repository(({ cwd, write, commit }) => {
		write('frontend/drizzle/old.sql');
		const base = commit();
		mkdirSync(join(cwd, 'worker'), { recursive: true });
		renameSync(join(cwd, 'frontend/drizzle/old.sql'), join(cwd, 'worker/renamed\nwith spaces.sql'));
		const head = commit();
		assert.deepEqual(selectChecks({ eventName: 'pull_request', base, head, cwd }), {
			...app,
			worker: true,
			python_backend: true,
			state_worker: true
		});
	});
});

test('PR comparison uses merge base and includes source changes beyond 3000 documentation paths', () => {
	repository(({ cwd, git, write, commit }) => {
		write('README.md');
		const common = commit();
		git('checkout', '-qb', 'feature');
		for (let i = 0; i < 3001; i++) write(`docs/${i}.md`);
		write('frontend/src/page.svelte');
		const head = commit();
		git('checkout', '-q', '-b', 'base', common);
		write('worker/base-only.py');
		const base = commit();
		assert.deepEqual(selectChecks({ eventName: 'pull_request', base, head, cwd }), app);
	});
});

test('CLI writes literal booleans to GitHub outputs without dependencies', () => {
	repository(({ cwd, write, commit }) => {
		write('README.md');
		const base = commit();
		write('docs/new.md');
		const head = commit();
		const output = join(cwd, 'outputs');
		execFileSync(process.execPath, [new URL('./ci-changes.mjs', import.meta.url).pathname], {
			cwd,
			env: {
				...process.env,
				CI_EVENT_NAME: 'pull_request',
				CI_BASE_SHA: base,
				CI_HEAD_SHA: head,
				GITHUB_OUTPUT: output
			}
		});
		assert.equal(
			readFileSync(output, 'utf8'),
			'application=false\nworker=false\nscan_worker=false\npython_backend=false\nstate_worker=false\nmobile=false\n'
		);
	});
});

test('application consumers retain automatic checks', () => {
	assert.deepEqual(classifyPaths(['backend/src/http/inventory.ts']), app);
	assert.deepEqual(classifyPaths(['backend/Dockerfile']), app);
	assert.deepEqual(classifyPaths(['frontend/Dockerfile']), app);
	assert.deepEqual(classifyPaths(['worker/Dockerfile']), {
		...none,
		worker: true
	});
	assert.deepEqual(classifyPaths(['backend/drizzle/meta/_journal.json']), {
		...app,
		worker: true,
		python_backend: true,
		state_worker: true
	});
	assert.deepEqual(classifyPaths(['contracts/src/inventory.ts']), {
		...app,
		python_backend: true,
		state_worker: false
	});
});

test('JavaScript manifests do not run unrelated Python suites', () => {
	for (const path of ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'])
		assert.deepEqual(classifyPaths([path]), app, path);
	assert.deepEqual(
		classifyPaths(['frontend/.node-version']),
		{ ...app, mobile: true },
		'frontend/.node-version'
	);
});

test('Python-only API/core changes and shared contracts select Python checks', () => {
	for (const path of [
		'backend/api/src/spellbook_api/main.py',
		'backend/api/uv.lock',
		'backend/api/Dockerfile',
		'backend/core/src/spellbook_core/mtg/inventory.py',
		'backend/core/pyproject.toml',
		'backend/core/uv.lock',
		'scripts/check_python_boundaries.py',
		'scripts/test_python_boundaries.py'
	])
		assert.deepEqual(
			classifyPaths([path]),
			{
				...none,
				python_backend: true,
				state_worker: path.startsWith('backend/core/')
			},
			path
		);
	assert.deepEqual(classifyPaths(['contracts/fixtures/wire.json']), {
		...app,
		python_backend: true
	});
	assert.deepEqual(classifyPaths(['backend/api/README.md', 'backend/core/README.md']), none);
	const source = workflow('ci.yml');
	assert.match(source, /name: Python API\/Core/);
	const api = job(source, 'python-backend');
	assert.match(api, /needs: changes/);
	assert.match(api, /if: needs.changes.outputs.python_backend == 'true'/);
	const boundary = commands('python-backend', {
		...none,
		python_backend: true
	});
	assert.ok(
		boundary.some((command) => command.endsWith('python scripts/check_python_boundaries.py'))
	);
	assert.ok(
		boundary.some((command) =>
			command.endsWith('python -m unittest discover -s scripts -p test_python_boundaries.py')
		)
	);
});

test('a later Python-only edit selects API/core after their first addition', () => {
	repository(({ cwd, write, commit }) => {
		write('backend/core/src/spellbook_core/query.py');
		commit();
		write('docs/change.md');
		const base = commit();
		write('backend/core/src/spellbook_core/query.py', 'changed\n');
		const head = commit();
		assert.deepEqual(selectChecks({ eventName: 'pull_request', base, head, cwd }), {
			...none,
			python_backend: true,
			state_worker: true
		});
	});
});

test('worker-only edits enforce Python boundaries in the existing worker job', () => {
	const source = job(workflow('ci.yml'), 'worker-tests');
	assert.match(source, /needs: changes/);
	assert.doesNotMatch(source, /needs:.*python-backend/);
	const worker = commands('workers', { ...none, worker: true }).join('\n');
	assert.ok(
		worker.includes('uv run --no-project --python 3.14.8 python scripts/check_python_boundaries.py')
	);
	assert.ok(
		worker.includes(
			'uv run --no-project --python 3.14.8 python -m unittest discover -s scripts -p test_python_boundaries.py'
		)
	);
	assert.ok(
		!commands('workers', { ...none, worker: true, python_backend: true }).some((command) =>
			command.includes('check_python_boundaries')
		)
	);
	for (const [paths, workerBoundary] of [
		[['backend/workers/catalog/src/worker/main.py'], true],
		[['backend/workers/scan/src/scan_worker/main.py'], true],
		[['backend/api/src/spellbook_api/main.py'], false],
		[['backend/core/src/spellbook_core/query.py'], false],
		[['backend/drizzle/0024.sql'], false],
		[['contracts/openapi.json'], false],
		[['unknown/source.ts'], false],
		[['backend/workers/catalog/uv.lock', 'backend/api/uv.lock'], false]
	]) {
		const selected = classifyPaths(paths);
		assert.equal(
			(selected.worker || selected.scan_worker) && !selected.python_backend,
			workerBoundary,
			paths.join(', ')
		);
	}
	assert.equal(selectChecks({ eventName: 'workflow_dispatch' }).python_backend, true);
});

test('relocated worker package edits select their consumers before generic backend routing', () => {
	for (const [directory, module, expected] of [
		['catalog', 'worker', { ...none, worker: true }],
		['scan', 'scan_worker', { ...app, scan_worker: true }]
	]) {
		for (const file of [
			`src/${module}/main.py`,
			'tests/test_main.py',
			'pyproject.toml',
			'uv.lock',
			'Dockerfile',
			'.dockerignore'
		])
			assert.deepEqual(classifyPaths([`backend/workers/${directory}/${file}`]), expected, file);
		assert.deepEqual(classifyPaths([`backend/workers/${directory}/README.md`]), none);
		repository(({ cwd, write, commit }) => {
			// The fixture has only the relocated package, with no legacy directories.
			write(`backend/workers/${directory}/src/${module}/main.py`);
			let base = commit();
			for (const file of [
				'src/main.py',
				'tests/test_main.py',
				'pyproject.toml',
				'uv.lock',
				'Dockerfile',
				'README.md'
			]) {
				write(`backend/workers/${directory}/${file}`, 'changed\n');
				const head = commit();
				assert.deepEqual(
					selectChecks({ eventName: 'pull_request', base, head, cwd }),
					file === 'README.md' ? none : expected,
					file
				);
				base = head;
			}
		});
	}
});

test('main pushes select their actual changed paths as well', () => {
	repository(({ cwd, write, commit }) => {
		write('README.md');
		let base = commit();
		for (const [path, checks] of [
			['docs/changed.md', none],
			['backend/src/http/inventory.ts', app],
			['unknown/source.ts', all]
		]) {
			write(path);
			const head = commit();
			assert.deepEqual(selectChecks({ eventName: 'push', base, head, cwd }), checks, path);
			base = head;
		}
	});
});

test('state worker and Core/SQL changes select the packaged state consumer', () => {
	for (const path of [
		'backend/workers/state/pyproject.toml',
		'backend/workers/state/uv.lock',
		'backend/workers/state/src/spellbook_state/main.py',
		'backend/core/src/spellbook_core/mtg/decks/mutation.py'
	]) {
		assert.deepEqual(classifyPaths([path]), {
			...none,
			python_backend: true,
			state_worker: true
		});
	}
	assert.equal(classifyPaths(['backend/drizzle/0024_qr_authorizations.sql']).state_worker, true);
	assert.ok(
		commands('python-backend', {
			...none,
			python_backend: true,
			state_worker: true
		}).some((command) => command.startsWith('backend/workers/state: '))
	);
});

test('default Compose uses Python API, migrator and sole state scheduler ownership', () => {
	const source = readFileSync(new URL('../compose.yml', import.meta.url), 'utf8');
	assert.match(source, /api:\n\s+build:\n\s+context: \.\n\s+dockerfile: backend\/api\/Dockerfile/);
	assert.match(
		source,
		/state-worker:\n\s+build:\n\s+context: \.\n\s+dockerfile: backend\/workers\/state\/Dockerfile/
	);
	assert.match(source, /condition: service_completed_successfully/);
	assert.match(source, /command: \[("|')\/app\/backend\/api\/.venv\/bin\/spellbook-migrate\1\]/);
	assert.doesNotMatch(source, /backend\/Dockerfile|NODE_ENV/);
});

test('installed Python setup/start changes select every runtime consumer', () => {
	assert.deepEqual(classifyPaths(['scripts/python.mjs']), all);
});
