import { ALL_GAMES } from '#lib/state/activeGame.svelte.ts';

const GAME_PREFIXES = ALL_GAMES.map((game) => `/${game}/`);

export function hasWorkspaceNavigation(routeId: string | null, signedIn: boolean): boolean {
	return (
		signedIn &&
		routeId !== null &&
		(routeId === '/dashboard' ||
			GAME_PREFIXES.some((prefix) => routeId.startsWith(prefix)) ||
			routeId === '/settings' ||
			routeId.startsWith('/settings/') ||
			routeId === '/app/connect')
	);
}
