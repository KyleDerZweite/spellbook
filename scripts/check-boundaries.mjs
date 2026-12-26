import {
	API,
	ModuleKind,
	ModuleResolutionKind
} from '../frontend/node_modules/typescript/dist/api/sync/api.js';
import { serverFS } from '../frontend/node_modules/typescript/dist/api/fs.js';
import * as ast from '../frontend/node_modules/typescript/dist/ast/index.js';
import * as is from '../frontend/node_modules/typescript/dist/ast/is.js';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtinModules } from 'node:module';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const platformModules = new Set(builtinModules.map((name) => name.replace(/^node:/, '')));
const persistence = /^(pg|pg-pool|@aws-sdk\/client-s3|bcrypt|bcryptjs|argon2|scrypt-js)(\/|$)/;
const isStringLiteralLike = (node) =>
	is.isStringLiteral(node) || is.isNoSubstitutionTemplateLiteral(node);

function createApi(currentDirectory = repository) {
	return new API({
		currentDirectory,
		fs: {
			readFile: serverFS.useOS,
			directoryExists: serverFS.useOS,
			getAccessibleEntries: serverFS.useOS,
			realpath: serverFS.useOS,
			stat: serverFS.useOS,
			writeFile: serverFS.noop,
			removeFile: serverFS.noop,
			fileExists: (file) =>
				existsSync(file) ||
				(file.endsWith('.d.svelte.ts') && existsSync(file.replace(/\.d\.svelte\.ts$/, '.svelte')))
		}
	});
}

function files(directory) {
	if (!existsSync(directory)) return [];
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory())
			return ['node_modules', 'build', '.svelte-kit'].includes(entry.name) ? [] : files(path);
		return /\.(ts|js|mjs|svelte)$/.test(path) ? [path] : [];
	});
}

function importEdges(api, text, path, errors = [], file = path) {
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
	const lease = api.createSourceFile(path.endsWith('.svelte') ? `${path}.ts` : path, text);
	const source = lease.sourceFile;
	const imports = [];
	const bindings = new Set();
	try {
		for (const node of source.statements) {
			if (
				!is.isImportDeclaration(node) ||
				node.importClause?.isTypeOnly ||
				!isStringLiteralLike(node.moduleSpecifier) ||
				!/(^|\/)saved-state\/workspace\.svelte(?:\.ts)?$/.test(node.moduleSpecifier.text)
			)
				continue;
			const named = node.importClause?.namedBindings;
			if (named && is.isNamedImports(named))
				for (const binding of named.elements)
					if (
						!binding.isTypeOnly &&
						(binding.propertyName ?? binding.name).text === 'workspaceSavedState'
					)
						bindings.add(binding.name.text);
		}
		function calculation(node) {
			if (is.isFunctionLike(node)) return;
			if (
				is.isCallExpression(node) &&
				is.isPropertyAccessExpression(node.expression) &&
				node.expression.name.text === 'subscribe' &&
				is.isIdentifier(node.expression.expression) &&
				bindings.has(node.expression.expression.text)
			) {
				const { line, character } = source.getLineAndCharacterOfPosition(node.getStart(source));
				errors.push({
					rule: 'derived-workspace-subscription',
					file,
					message: `${file}:${line + 1}:${character + 1}: workspaceSavedState.subscribe() mutates reactive state inside $derived and can cause state_unsafe_mutation; subscribe during component initialization or an effect.`
				});
			}
			node.forEachChild(calculation);
		}

		function visit(node) {
			if (is.isCallExpression(node)) {
				if (is.isIdentifier(node.expression) && node.expression.text === '$derived')
					node.arguments.forEach(calculation);
				if (
					is.isPropertyAccessExpression(node.expression) &&
					is.isIdentifier(node.expression.expression) &&
					node.expression.expression.text === '$derived' &&
					node.expression.name.text === 'by'
				) {
					const callback = node.arguments[0];
					if (callback && (is.isArrowFunction(callback) || is.isFunctionExpression(callback)))
						calculation(callback.body);
				}
			}
			if (
				(is.isImportDeclaration(node) || is.isExportDeclaration(node)) &&
				node.moduleSpecifier &&
				isStringLiteralLike(node.moduleSpecifier)
			) {
				imports.push({ specifier: node.moduleSpecifier.text });
			}
			if (
				is.isImportTypeNode(node) &&
				is.isLiteralTypeNode(node.argument) &&
				isStringLiteralLike(node.argument.literal)
			)
				imports.push({ specifier: node.argument.literal.text });
			if (
				is.isCallExpression(node) &&
				(node.expression.kind === ast.SyntaxKind.ImportKeyword ||
					(is.isIdentifier(node.expression) && node.expression.text === 'require')) &&
				node.arguments[0] &&
				isStringLiteralLike(node.arguments[0])
			)
				imports.push({ specifier: node.arguments[0].text });
			node.forEachChild(visit);
		}
		visit(source);
		return imports;
	} finally {
		lease.dispose();
	}
}

export function importSpecifiers(text, path) {
	const api = createApi();
	try {
		return importEdges(api, text, path).map((edge) => edge.specifier);
	} finally {
		api.close();
	}
}

export function checkBoundaries(root = repository) {
	const errors = [];
	const api = createApi(root);
	const resolvers = new Map();
	function resolverFor(path) {
		const owner = path.startsWith(join(root, 'frontend') + '/')
			? 'frontend'
			: path.startsWith(join(root, 'backend') + '/')
				? 'backend'
				: 'contracts';
		let resolver = resolvers.get(owner);
		if (!resolver) {
			const config = join(root, owner, 'tsconfig.json');
			const configured = existsSync(config)
				? api.parseJsonConfigFileContent(api.readConfigFile(config).config, {
						configFileName: config
					}).options
				: {};
			resolver = api.createModuleResolver({
				...configured,
				moduleResolution: ModuleResolutionKind.Bundler,
				module: ModuleKind.ESNext,
				allowImportingTsExtensions: true,
				allowArbitraryExtensions: true
			});
			resolvers.set(owner, resolver);
		}
		return resolver;
	}

	try {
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
			const resolver = resolverFor(path);
			for (const { specifier } of importEdges(
				api,
				readFileSync(path, 'utf8'),
				path,
				errors,
				file
			)) {
				const result = resolver.resolveModuleName(specifier, dirname(path), ModuleKind.ESNext)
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
	} finally {
		for (const resolver of resolvers.values()) resolver.dispose();
		api.close();
	}
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const errors = checkBoundaries();
	for (const error of errors)
		console.error(error.message ?? `${error.rule}: ${error.file} imports ${error.specifier}`);
	if (errors.length) process.exitCode = 1;
	else console.log('Workspace dependency directions passed.');
}
