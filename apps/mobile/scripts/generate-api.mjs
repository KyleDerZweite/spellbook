import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const METHODS = ['get', 'post', 'patch', 'delete'];

const ROUTES = {
	'/api/v1/auth/login': ['post'],
	'/api/v1/auth/logout': ['post'],
	'/api/v1/auth/session': ['get'],
	'/api/v1/auth/qr/requests': ['post'],
	'/api/v1/auth/qr/requests/{code}': ['get'],
	'/api/v1/auth/qr/requests/{code}/decision': ['post'],
	'/api/v1/auth/qr/links/claim': ['post'],
	'/api/v1/auth/qr/token': ['post'],
	'/api/v1/mtg/catalog/search': ['get', 'post'],
	'/api/v1/mtg/catalog/printings/{printingId}': ['get'],
	'/api/v1/mtg/catalog/cards/{oracleId}/printings': ['get'],
	'/api/v1/mtg/inventory': ['get', 'post'],
	'/api/v1/mtg/inventory/{entryId}': ['patch', 'delete'],
	'/api/v1/mtg/inventory/groups': ['get'],
	'/api/v1/mtg/physical-boxes': ['get'],
	'/api/v1/mtg/cardstation/devices': ['get'],
	'/api/v1/mtg/cardstation/devices/{deviceId}/commands': ['post'],
	'/api/v1/mtg/deck-library': ['get'],
	'/api/v1/mtg/decks': ['post'],
	'/api/v1/mtg/decks/choices': ['get'],
	'/api/v1/mtg/decks/{deckId}': ['get', 'patch', 'delete'],
	'/api/v1/mtg/decks/{deckId}/cards': ['post'],
	'/api/v1/mtg/deck-cards/{entryId}': ['patch', 'delete']
};

const REF_PREFIX = '#/components/schemas/';
const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

function formatKey(key) {
	return IDENTIFIER.test(key) ? key : JSON.stringify(key);
}

function indentBlock(depth) {
	return '    '.repeat(depth);
}

function parenthesize(expr) {
	return expr.includes(' | ') || expr.includes(' & ') ? `(${expr})` : expr;
}

function collectRefs(value, sourceSchemas, collected) {
	if (!value || typeof value !== 'object') return;
	if (Array.isArray(value)) {
		for (const item of value) collectRefs(item, sourceSchemas, collected);
		return;
	}
	if (typeof value.$ref === 'string' && value.$ref.startsWith(REF_PREFIX)) {
		const name = value.$ref.slice(REF_PREFIX.length);
		if (!(name in collected)) {
			if (!sourceSchemas[name]) throw new Error(`Missing schema: ${name}`);
			collected[name] = sourceSchemas[name];
			collectRefs(collected[name], sourceSchemas, collected);
		}
	}
	for (const child of Object.values(value)) collectRefs(child, sourceSchemas, collected);
}

function objectToTs(schema, depth) {
	const properties = schema.properties && typeof schema.properties === 'object' ? schema.properties : null;
	const required = new Set(Array.isArray(schema.required) ? schema.required : []);
	const additional = schema.additionalProperties;
	const entries = properties ? Object.entries(properties) : [];

	if (entries.length === 0) {
		if (additional === false) return 'Record<string, never>';
		if (additional && typeof additional === 'object') {
			return `Record<string, ${schemaToTs(additional, depth)}>`;
		}
		return 'Record<string, unknown>';
	}

	const inner = indentBlock(depth + 1);
	const lines = entries.map(([key, prop]) => {
		const opt = required.has(key) ? '' : '?';
		return `${inner}${formatKey(key)}${opt}: ${schemaToTs(prop, depth + 1)};`;
	});
	if (additional === true) {
		lines.push(`${inner}[key: string]: unknown;`);
	} else if (additional && typeof additional === 'object') {
		lines.push(`${inner}[key: string]: ${schemaToTs(additional, depth + 1)};`);
	}
	return `{\n${lines.join('\n')}\n${indentBlock(depth)}}`;
}

function singleTypeToTs(type, schema, depth) {
	switch (type) {
		case 'string':
			return 'string';
		case 'integer':
		case 'number':
			return 'number';
		case 'boolean':
			return 'boolean';
		case 'null':
			return 'null';
		case 'array':
			return schema.items ? `Array<${schemaToTs(schema.items, depth)}>` : 'Array<unknown>';
		case 'object':
			return objectToTs(schema, depth);
		default:
			return 'unknown';
	}
}

export function schemaToTs(schema, depth = 0) {
	if (!schema || typeof schema !== 'object') return 'unknown';

	if (typeof schema.$ref === 'string') {
		if (!schema.$ref.startsWith(REF_PREFIX)) {
			throw new Error(`Unsupported $ref: ${schema.$ref}`);
		}
		const name = schema.$ref.slice(REF_PREFIX.length);
		return `components["schemas"][${JSON.stringify(name)}]`;
	}

	if ('const' in schema) return JSON.stringify(schema.const);
	if (Array.isArray(schema.enum)) {
		return schema.enum.map((value) => JSON.stringify(value)).join(' | ');
	}

	const parts = [];
	if (Array.isArray(schema.allOf)) {
		parts.push(schema.allOf.map((item) => parenthesize(schemaToTs(item, depth))).join(' & '));
	}
	if (Array.isArray(schema.anyOf)) {
		parts.push(schema.anyOf.map((item) => parenthesize(schemaToTs(item, depth))).join(' | '));
	}
	if (Array.isArray(schema.oneOf)) {
		parts.push(schema.oneOf.map((item) => parenthesize(schemaToTs(item, depth))).join(' | '));
	}

	if (Array.isArray(schema.type)) {
		parts.push(schema.type.map((type) => singleTypeToTs(type, schema, depth)).join(' | '));
	} else if (typeof schema.type === 'string') {
		parts.push(singleTypeToTs(schema.type, schema, depth));
	} else if (schema.properties || schema.additionalProperties !== undefined) {
		parts.push(objectToTs(schema, depth));
	}

	if (parts.length === 0) return 'unknown';
	if (parts.length === 1) return parts[0];
	return parts.map(parenthesize).join(' & ');
}

function renderParameters(params, depth) {
	if (!Array.isArray(params) || params.length === 0) return null;
	const grouped = { path: [], query: [] };
	for (const param of params) {
		if (param.in === 'path' || param.in === 'query') grouped[param.in].push(param);
	}
	const lines = [];
	for (const kind of ['query', 'path']) {
		if (grouped[kind].length === 0) continue;
		const inner = indentBlock(depth + 1);
		const fields = grouped[kind].map((param) => {
			const opt = param.required ? '' : '?';
			return `${indentBlock(depth + 2)}${formatKey(param.name)}${opt}: ${schemaToTs(param.schema, depth + 2)};`;
		});
		const required = kind === 'path' || grouped[kind].some((param) => param.required);
		lines.push(`${inner}${kind}${required ? '' : '?'}: {\n${fields.join('\n')}\n${inner}};`);
	}
	if (lines.length === 0) return null;
	return `{\n${lines.join('\n')}\n${indentBlock(depth)}}`;
}

function renderOperation(operation, depth) {
	const inner = indentBlock(depth + 1);
	const lines = [];
	const params = renderParameters(operation.parameters, depth + 1);
	if (params) lines.push(`${inner}parameters: ${params};`);

	const requestSchema = operation.requestBody?.content?.['application/json']?.schema;
	if (requestSchema) {
		const opt = operation.requestBody.required ? '' : '?';
		lines.push(
			`${inner}requestBody${opt}: {\n${indentBlock(depth + 2)}content: {\n${indentBlock(depth + 3)}"application/json": ${schemaToTs(requestSchema, depth + 3)};\n${indentBlock(depth + 2)}};\n${inner}};`
		);
	}

	const responses = Object.entries(operation.responses ?? {}).map(([status, response]) => {
		const responseSchema = response?.content?.['application/json']?.schema;
		const statusKey = /^\d+$/.test(status) ? status : JSON.stringify(status);
		if (!responseSchema) {
			return `${indentBlock(depth + 2)}${statusKey}: Record<never, never>;`;
		}
		return `${indentBlock(depth + 2)}${statusKey}: {\n${indentBlock(depth + 3)}content: {\n${indentBlock(depth + 4)}"application/json": ${schemaToTs(responseSchema, depth + 4)};\n${indentBlock(depth + 3)}};\n${indentBlock(depth + 2)}};`;
	});
	lines.push(`${inner}responses: {\n${responses.join('\n')}\n${inner}};`);
	return `{\n${lines.join('\n')}\n${indentBlock(depth)}}`;
}

export function generateApiTypes(contract, routes = ROUTES) {
	const sourceSchemas = contract.components?.schemas ?? {};
	const schemas = {};
	const pathLines = [];

	for (const [route, methods] of Object.entries(routes)) {
		const source = contract.paths?.[route];
		if (!source) throw new Error(`Missing route: ${route}`);

		const routeLines = [];
		const routeParams = renderParameters(source.parameters, 2);
		if (routeParams) {
			routeLines.push(`${indentBlock(2)}parameters: ${routeParams};`);
			collectRefs(source.parameters, sourceSchemas, schemas);
		} else {
			routeLines.push(`${indentBlock(2)}parameters?: never;`);
		}

		const activeMethods = new Set(methods);
		for (const method of METHODS) {
			if (!activeMethods.has(method)) {
				routeLines.push(`${indentBlock(2)}${method}?: never;`);
				continue;
			}
			const operation = source[method];
			if (!operation) throw new Error(`Missing operation: ${method} ${route}`);
			collectRefs(operation, sourceSchemas, schemas);
			routeLines.push(`${indentBlock(2)}${method}: ${renderOperation(operation, 2)};`);
		}
		pathLines.push(
			`${indentBlock(1)}${JSON.stringify(route)}: {\n${routeLines.join('\n')}\n${indentBlock(1)}};`
		);
	}

	const schemaLines = Object.entries(schemas).map(
		([name, schema]) => `${indentBlock(2)}${formatKey(name)}: ${schemaToTs(schema, 2)};`
	);

	return [
		'// Generated from contracts/openapi.json by npm run generate:api.',
		'export interface paths {',
		...pathLines,
		'}',
		'export interface components {',
		'    schemas: {',
		...schemaLines,
		'    };',
		'}',
		''
	].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const source = new URL('../../../contracts/openapi.json', import.meta.url);
	const output = new URL('../src/api.generated.ts', import.meta.url);
	const contract = JSON.parse(await readFile(source, 'utf8'));
	const generated = generateApiTypes(contract);
	if (process.argv.includes('--check')) {
		if ((await readFile(output, 'utf8')) !== generated) {
			throw new Error('Run npm run generate:api and commit the updated API types.');
		}
	} else {
		await writeFile(output, generated);
	}
}
