import type { Game } from '#lib/search/types.ts';

export const ACTIVE_GAME_COOKIE = 'spellbook_game';
export const DEFAULT_GAME: Game = 'mtg';

/** Games that actually have catalog + inventory support right now. */
export const AVAILABLE_GAMES: Game[] = ['mtg'];

/** Games with a public placeholder page, but no catalog or inventory yet. */
export const PLANNED_GAMES: Game[] = ['pokemon', 'yugioh', 'digimon'];

export function isAvailableGame(value: unknown): value is Game {
	return typeof value === 'string' && AVAILABLE_GAMES.includes(value as Game);
}

/** Shared active-game selection. Game-specific pages live under their game prefix. */
class ActiveGameState {
	current: Game = $state(DEFAULT_GAME);

	set(game: Game): void {
		if (!AVAILABLE_GAMES.includes(game)) {
			return;
		}
		this.current = game;
		if (typeof document !== 'undefined') {
			const oneYear = 60 * 60 * 24 * 365;
			document.cookie = `${ACTIVE_GAME_COOKIE}=${game}; path=/; max-age=${oneYear}; samesite=lax`;
		}
	}

	/** Server hook seeds this from the request cookie on load. */
	hydrate(game: Game | null | undefined): void {
		if (game && AVAILABLE_GAMES.includes(game)) {
			this.current = game;
		}
	}
}

export const activeGameState = new ActiveGameState();
