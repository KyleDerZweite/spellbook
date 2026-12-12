import { describe, expect, it } from 'vitest';
import { load } from '../../src/routes/+layout.server';
import { isAvailableGame, PLANNED_GAMES } from '../../src/lib/state/activeGame.svelte';

describe('available game selection', () => {
	it.each(['pokemon', 'yugioh', 'digimon', 'invalid', undefined])(
		'normalizes unsupported cookie %s to MTG',
		async (game) => {
			const result = await load({ locals: { user: null }, cookies: { get: () => game } } as never);
			expect(result).toMatchObject({ activeGame: 'mtg' });
			expect(isAvailableGame(game)).toBe(false);
		}
	);
	it('accepts MTG as the only enabled game', () => {
		expect(isAvailableGame('mtg')).toBe(true);
	});

	it('lists planned games separately from available games', () => {
		expect(PLANNED_GAMES).toEqual(['pokemon', 'yugioh', 'digimon']);
		for (const game of PLANNED_GAMES) expect(isAvailableGame(game)).toBe(false);
	});
});
