import type { Game } from '#lib/search/types.ts';

/** Every game that owns a palette in `lib/theme/palettes.css`. */
export const PALETTE_GAMES = [
	'mtg',
	'pokemon',
	'yugioh',
	'digimon'
] as const satisfies readonly Game[];

export type PaletteGame = (typeof PALETTE_GAMES)[number];

/** Dictionary keys naming each palette's game. */
export const PALETTE_NAME_KEYS = {
	mtg: 'games.mtg',
	pokemon: 'games.pokemon',
	yugioh: 'games.yugioh',
	digimon: 'games.digimon'
} as const satisfies Record<PaletteGame, string>;

/** Dictionary keys naming each ramp slot, in token order. */
export const PALETTE_SLOT_KEYS = {
	mtg: [
		'design.palettes.mtg.slot.1',
		'design.palettes.mtg.slot.2',
		'design.palettes.mtg.slot.3',
		'design.palettes.mtg.slot.4',
		'design.palettes.mtg.slot.5'
	],
	pokemon: [
		'design.palettes.pokemon.slot.1',
		'design.palettes.pokemon.slot.2',
		'design.palettes.pokemon.slot.3',
		'design.palettes.pokemon.slot.4',
		'design.palettes.pokemon.slot.5'
	],
	yugioh: [
		'design.palettes.yugioh.slot.1',
		'design.palettes.yugioh.slot.2',
		'design.palettes.yugioh.slot.3',
		'design.palettes.yugioh.slot.4',
		'design.palettes.yugioh.slot.5'
	],
	digimon: [
		'design.palettes.digimon.slot.1',
		'design.palettes.digimon.slot.2',
		'design.palettes.digimon.slot.3',
		'design.palettes.digimon.slot.4',
		'design.palettes.digimon.slot.5'
	]
} as const satisfies Record<PaletteGame, readonly [string, string, string, string, string]>;

/** The five semantic ramp slots whose meaning follows the active game. */
export const GAME_RAMP_TOKENS = [
	'--color-game-1',
	'--color-game-2',
	'--color-game-3',
	'--color-game-4',
	'--color-game-5'
] as const;
