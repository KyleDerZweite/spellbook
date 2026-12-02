import type { Api, Schema } from './api';

export const deckRoles = ['commander', 'main', 'sideboard', 'companion'] as const;
export type DeckRole = (typeof deckRoles)[number];
export const deckFormats = ['Commander', 'Standard', 'Modern', 'Pauper', 'Casual'];

export function addDeckCard(
	api: Api,
	requestId: string,
	deckId: string,
	card: Schema<'CardDocument'>,
	role: DeckRole
) {
	return api('post', '/api/v1/mtg/decks/{deckId}/cards', {
		path: { deckId },
		body: {
			requestId,
			catalogCardId: card.id,
			canonicalCardId: card.oracle_id,
			name: card.name,
			setCode: card.set_code || undefined,
			imageUri: card.image_uri_small || card.image_uri || undefined,
			quantity: 1,
			role
		}
	});
}
