import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseCardstationCommandRequest } from '../src/cardstation-relay.ts';
import { ValidationError } from '../src/validation.ts';

const fixture = JSON.parse(
	readFileSync(new URL('../fixtures/cardstation-sort-rule.v1.json', import.meta.url), 'utf8')
);

test('commands carry a valid rule only for set_sort_rule', () => {
	assert.deepEqual(parseCardstationCommandRequest({ type: 'set_sort_rule', rule: fixture.rule }), {
		type: 'set_sort_rule',
		rule: fixture.rule
	});
	for (const type of ['start', 'pause', 'stop'])
		assert.deepEqual(parseCardstationCommandRequest({ type }), { type });
});

test('malformed commands and invalid rules are rejected', () => {
	for (const invalid of [
		null,
		[],
		{},
		{ type: 'home' },
		{ type: 'set_sort_rule' },
		{ type: 'start', rule: fixture.rule },
		{ type: 'stop', force: true },
		{ type: 'set_sort_rule', rule: fixture.rule, force: true },
		...fixture.invalid.map((rule: unknown) => ({ type: 'set_sort_rule', rule }))
	])
		assert.throws(() => parseCardstationCommandRequest(invalid), ValidationError);
});
