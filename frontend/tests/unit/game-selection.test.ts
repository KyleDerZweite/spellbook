import { describe, expect, it } from 'vitest';
import { load } from '../../src/routes/+layout.server';
import {
	gameFromPathname,
	isAvailableGame,
	isHomePathname,
	paletteGameForPathname,
	PLANNED_GAMES
} from '../../src/lib/state/activeGame.svelte';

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

	it('keeps the palette on the selected game while staying on home routes', () => {
		expect(isHomePathname('/')).toBe(true);
		expect(isHomePathname('/dashboard')).toBe(true);
		expect(isHomePathname('/pokemon/search')).toBe(false);
		expect(paletteGameForPathname('/', 'pokemon')).toBe('pokemon');
		expect(paletteGameForPathname('/dashboard', 'digimon')).toBe('digimon');
		expect(paletteGameForPathname('/', 'invalid')).toBe('mtg');
		expect(paletteGameForPathname('/', undefined)).toBe('mtg');
		// Game routes always follow their prefix, never the cookie.
		expect(paletteGameForPathname('/yugioh/search', 'pokemon')).toBe('yugioh');
		expect(paletteGameForPathname('/mtg/search', 'digimon')).toBe('mtg');
	});

	it.each([
		['/mtg/search', 'mtg'],
		['/pokemon/search', 'pokemon'],
		['/yugioh/inventory', 'yugioh'],
		['/digimon/decks', 'digimon'],
		['/', 'mtg'],
		['/dashboard', 'mtg'],
		['/settings/profile-card', 'mtg'],
		['/unknown/search', 'mtg']
	] as const)('resolves %s to game %s', (pathname, game) => {
		expect(gameFromPathname(pathname)).toBe(game);
	});
});
