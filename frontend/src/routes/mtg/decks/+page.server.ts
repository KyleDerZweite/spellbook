import { loadDeckPage } from '#lib/features/decks/server/loader.server.ts';
import { deckActions } from '#lib/features/decks/server/actions.server.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => loadDeckPage(event);

export const actions: Actions = deckActions;
