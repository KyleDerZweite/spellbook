import assert from 'node:assert/strict';
import test from 'node:test';
import { generateApiTypes, schemaToTs } from './generate-api.mjs';

test('schemaToTs converts primitives, arrays, refs, enums, and consts', () => {
	assert.equal(schemaToTs({ type: 'string' }), 'string');
	assert.equal(schemaToTs({ type: 'integer' }), 'number');
	assert.equal(schemaToTs({ type: ['string', 'null'] }), 'string | null');
	assert.equal(schemaToTs({ const: 'set_sort_rule' }), '"set_sort_rule"');
	assert.equal(schemaToTs({ enum: ['a', 'b'] }), '"a" | "b"');
	assert.equal(
		schemaToTs({ type: 'array', items: { $ref: '#/components/schemas/Card' } }),
		'Array<components["schemas"]["Card"]>'
	);
});

test('schemaToTs handles objects, additionalProperties, and combinators', () => {
	assert.equal(schemaToTs({ type: 'object', additionalProperties: false }), 'Record<string, never>');
	assert.equal(
		schemaToTs({ type: 'object', additionalProperties: { type: 'number' } }),
		'Record<string, number>'
	);
	assert.equal(
		schemaToTs({
			type: 'object',
			required: ['id'],
			properties: {
				id: { type: 'string' },
				'weird-key': { type: 'boolean' }
			}
		}),
		'{\n    id: string;\n    "weird-key"?: boolean;\n}'
	);
	assert.equal(
		schemaToTs({
			allOf: [{ $ref: '#/components/schemas/Base' }, { type: 'object', additionalProperties: true }]
		}),
		'components["schemas"]["Base"] & Record<string, unknown>'
	);
	assert.equal(
		schemaToTs({ anyOf: [{ type: 'string' }, { type: 'null' }] }),
		'string | null'
	);
});

test('generateApiTypes emits paths and transitive component schemas', () => {
	const output = generateApiTypes(
		{
			paths: {
				'/items/{id}': {
					parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
					get: {
						responses: {
							200: { content: { 'application/json': { $ref: '#/components/schemas/Item' } } },
							404: { description: 'Not found' }
						}
					}
				}
			},
			components: {
				schemas: {
					Item: {
						type: 'object',
						required: ['meta'],
						properties: { meta: { $ref: '#/components/schemas/Meta' } }
					},
					Meta: { type: 'object', properties: { tag: { type: 'string' } } }
				}
			}
		},
		{ '/items/{id}': ['get'] }
	);

	assert.match(output, /"\/items\/\{id\}":/);
	assert.match(output, /post\?: never;/);
	assert.match(output, /404: Record<never, never>;/);
	assert.match(output, /Meta: \{/);
});
