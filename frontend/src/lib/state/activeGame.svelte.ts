import type { Game } from '#lib/search/types.ts';

export const ACTIVE_GAME_COOKIE = 'spellbook_game';
export const DEFAULT_GAME: Game = 'mtg';

/** Games that actually have catalog + inventory support right now. */
export const AVAILABLE_GAMES: Game[] = ['mtg'];

/** Games with a public placeholder page, but no catalog or inventory yet. */
export const PLANNED_GAMES: Game[] = ['pokemon', 'yugioh', 'digimon'];

/** Every game Spellbook knows about, available or planned. */
export const ALL_GAMES: Game[] = [...AVAILABLE_GAMES, ...PLANNED_GAMES];

/** Game prefix of a pathname, falling back to MTG on shared and unknown paths. */
export function gameFromPathname(pathname: string): Game {
	const segment = pathname.split('/').filter(Boolean)[0];
	return ALL_GAMES.includes(segment as Game) ? (segment as Game) : DEFAULT_GAME;
}

export function isAvailableGame(value: unknown): value is Game {
	return typeof value === 'string' && AVAILABLE_GAMES.includes(value as Game);
}

export function isKnownGame(value: unknown): value is Game {
	return typeof value === 'string' && ALL_GAMES.includes(value as Game);
}

/** Home routes have no game prefix; the selected game only repaints the palette there. */
export function isHomePathname(pathname: string): boolean {
	return pathname === '/' || pathname === '/dashboard';
}

/**
 * Palette owner for a pathname. Game routes always follow their prefix; home
 * routes follow the `spellbook_game` cookie so switching games on home stays
 * on the page and only repaints.
 */
export function paletteGameForPathname(pathname: string, cookieValue: unknown): Game {
	if (isHomePathname(pathname) && isKnownGame(cookieValue)) return cookieValue;
	return gameFromPathname(pathname);
}

/** Shared active-game selection. Game-specific pages live under their game prefix. */
class ActiveGameState {
	current: Game = $state(DEFAULT_GAME);
	/** Palette game for shared home routes (all known games, cookie-backed). */
	paletteGame: Game = $state(DEFAULT_GAME);

	setPaletteGame(game: Game, persist = true): void {
		this.paletteGame = game;
		if (typeof document !== 'undefined') {
			document.documentElement.dataset.palette = game;
			if (persist) {
				const oneYear = 60 * 60 * 24 * 365;
				document.cookie = `${ACTIVE_GAME_COOKIE}=${game}; path=/; max-age=${oneYear}; samesite=lax`;
			}
		}
	}

	/** Seed the palette game from the cookie on the client (all known games). */
	hydratePalette(game: unknown): void {
		if (isKnownGame(game)) this.paletteGame = game;
	}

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
