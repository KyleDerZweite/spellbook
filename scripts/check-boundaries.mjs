import ts from '../frontend/node_modules/typescript/lib/typescript.js';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtinModules } from 'node:module';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const platformModules = new Set(builtinModules.map((name) => name.replace(/^node:/, '')));
const persistence = /^(pg|pg-pool|@aws-sdk\/client-s3|bcrypt|bcryptjs|argon2|scrypt-js)(\/|$)/;

function files(directory) {
	if (!existsSync(directory)) return [];
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory())
			return ['node_modules', 'build', '.svelte-kit'].includes(entry.name) ? [] : files(path);
		return /\.(ts|js|mjs|svelte)$/.test(path) ? [path] : [];
	});
}

function importEdges(text, path, errors = [], file = path) {
	if (path.endsWith('.svelte')) {
		const original = text;
		const characters = [...text.replace(/[^\n]/g, ' ')];
		for (const match of original.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) {
			const start = match.index + match[0].indexOf('>') + 1;
			for (let index = 0; index < match[1].length; index++)
				characters[start + index] = match[1][index];
		}
		text = characters.join('');
	}
	const source = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
	const imports = [];
	const bindings = new Set();
	for (const node of source.statements) {
		if (
			!ts.isImportDeclaration(node) ||
			node.importClause?.isTypeOnly ||
			!ts.isStringLiteralLike(node.moduleSpecifier) ||
			!/(^|\/)saved-state\/workspace\.svelte(?:\.ts)?$/.test(node.moduleSpecifier.text)
		)
			continue;
		const named = node.importClause?.namedBindings;
		if (named && ts.isNamedImports(named))
			for (const binding of named.elements)
				if (
					!binding.isTypeOnly &&
					(binding.propertyName ?? binding.name).text === 'workspaceSavedState'
				)
					bindings.add(binding.name.text);
	}
	function calculation(node) {
		if (ts.isFunctionLike(node)) return;
		if (
			ts.isCallExpression(node) &&
			ts.isPropertyAccessExpression(node.expression) &&
			node.expression.name.text === 'subscribe' &&
			ts.isIdentifier(node.expression.expression) &&
			bindings.has(node.expression.expression.text)
		) {
			const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
			errors.push({
				rule: 'derived-workspace-subscription',
				file,
				message: `${file}:${line + 1}:${character + 1}: workspaceSavedState.subscribe() mutates reactive state inside $derived and can cause state_unsafe_mutation; subscribe during component initialization or an effect.`
			});
		}
		ts.forEachChild(node, calculation);
	}

	function visit(node) {
		if (ts.isCallExpression(node)) {
			if (ts.isIdentifier(node.expression) && node.expression.text === '$derived')
				node.arguments.forEach(calculation);
			if (
				ts.isPropertyAccessExpression(node.expression) &&
				ts.isIdentifier(node.expression.expression) &&
				node.expression.expression.text === '$derived' &&
				node.expression.name.text === 'by'
			) {
				const callback = node.arguments[0];
				if (callback && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)))
					calculation(callback.body);
			}
		}
		if (
			(ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
			node.moduleSpecifier &&
			ts.isStringLiteralLike(node.moduleSpecifier)
		) {
			imports.push({ specifier: node.moduleSpecifier.text });
		}
		if (
			ts.isImportTypeNode(node) &&
			ts.isLiteralTypeNode(node.argument) &&
			ts.isStringLiteralLike(node.argument.literal)
		)
			imports.push({ specifier: node.argument.literal.text });
		if (
			ts.isCallExpression(node) &&
			(node.expression.kind === ts.SyntaxKind.ImportKeyword ||
				(ts.isIdentifier(node.expression) && node.expression.text === 'require')) &&
			node.arguments[0] &&
			ts.isStringLiteralLike(node.arguments[0])
		)
			imports.push({ specifier: node.arguments[0].text });
		ts.forEachChild(node, visit);
	}
	visit(source);
	return imports;
}

export function importSpecifiers(text, path) {
	return importEdges(text, path).map((edge) => edge.specifier);
}

export function checkBoundaries(root = repository) {
	const errors = [];
	const optionsByOwner = new Map();
	function compilerOptions(path) {
		const owner = path.startsWith(join(root, 'frontend') + '/')
			? 'frontend'
			: path.startsWith(join(root, 'backend') + '/')
				? 'backend'
				: 'contracts';
		const cached = optionsByOwner.get(owner);
		if (cached) return cached;
		const config = join(root, owner, 'tsconfig.json');
		const configured = existsSync(config)
			? ts.parseJsonConfigFileContent(
					ts.readConfigFile(config, ts.sys.readFile).config,
					ts.sys,
					dirname(config)
				).options
			: {};
		const options = {
			...configured,
			moduleResolution: ts.ModuleResolutionKind.Bundler,
			module: ts.ModuleKind.ESNext,
			allowImportingTsExtensions: true,
			allowArbitraryExtensions: true
		};
		optionsByOwner.set(owner, options);
		return options;
	}

	const input = [
		'frontend/src',
		'frontend/scripts',
		'backend/src',
		'backend/scripts',
		'contracts/src'
	].flatMap((directory) => files(join(root, directory)));
	for (const path of input) {
		const file = relative(root, path).replaceAll('\\', '/');
		const browser =
			file.startsWith('frontend/src/') &&
			!file.includes('/lib/server/') &&
			!/(\.server\.|\/\+server\.)/.test(file) &&
			!file.endsWith('/app.d.ts');
		for (const { specifier } of importEdges(readFileSync(path, 'utf8'), path, errors, file)) {
			const host = {
				...ts.sys,
				fileExists: (file) =>
					ts.sys.fileExists(file) ||
					(file.endsWith('.d.svelte.ts') &&
						ts.sys.fileExists(file.replace(/\.d\.svelte\.ts$/, '.svelte')))
			};
			const result = ts.resolveModuleName(specifier, path, compilerOptions(path), host)
				.resolvedModule?.resolvedFileName;
			const resolved = result?.replace(/\.d\.svelte\.ts$/, '.svelte');
			const target = resolved ? relative(root, realpathSync(resolved)).replaceAll('\\', '/') : '';
			const backend = target.startsWith('backend/') || specifier.startsWith('@spellbook/backend');
			const frontend =
				target.startsWith('frontend/') ||
				specifier === 'spellbook-frontend' ||
				specifier.startsWith('spellbook-frontend/');
			const server =
				backend || target.includes('/lib/server/') || /(\.server\.|\/\+server\.)/.test(target);
			const platform = specifier.startsWith('node:') || platformModules.has(specifier);
			let rule;
			if (!resolved && specifier.startsWith('#')) rule = 'unresolved-alias';
			if (browser && (server || persistence.test(specifier) || platform)) rule = 'browser-server';
			if (
				file.startsWith('backend/') &&
				(frontend ||
					specifier.startsWith('#lib/') ||
					specifier.startsWith('@sveltejs/') ||
					specifier.startsWith('$app/') ||
					specifier.startsWith('$env/') ||
					specifier.startsWith('$lib/') ||
					specifier === 'svelte' ||
					specifier.startsWith('svelte/'))
			)
				rule = 'backend-frontend';
			if (
				file.startsWith('contracts/') &&
				(backend ||
					frontend ||
					(resolved && !target.startsWith('contracts/')) ||
					platform ||
					(!specifier.startsWith('.') && !specifier.startsWith('@spellbook/contracts')))
			)
				rule = 'contracts-safe';
			const directPersistence =
				persistence.test(specifier) ||
				/\/node_modules\/(pg|pg-pool|bcrypt|bcryptjs|argon2|scrypt-js)\//.test(target) ||
				target === 'frontend/src/lib/server/db/client.ts' ||
				target === 'frontend/src/lib/server/db/schema.ts';
			if (file.startsWith('frontend/') && !browser && (directPersistence || backend))
				rule = 'frontend-persistence';
			if (
				file.startsWith('frontend/src/') &&
				(target.startsWith('frontend/scripts/') ||
					target.startsWith('scripts/') ||
					target.startsWith('backend/scripts/'))
			)
				rule = 'frontend-operator';
			if (file.startsWith('frontend/src/') && target.startsWith('frontend/tests/'))
				rule = 'frontend-test';
			if (rule) errors.push({ rule, file, specifier, target });
		}
	}
	return errors;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const errors = checkBoundaries();
	for (const error of errors)
		console.error(error.message ?? `${error.rule}: ${error.file} imports ${error.specifier}`);
	if (errors.length) process.exitCode = 1;
	else console.log('Workspace dependency directions passed.');
}
