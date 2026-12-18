import { localizeMessage } from '#lib/i18n/presentation.ts';
import { translate } from '#lib/i18n/messages.ts';
import type { DeckPatch } from '@spellbook/contracts/decks.ts';
import { fail, isHttpError, isRedirect, redirect } from '@sveltejs/kit';
import type { RequestEvent } from '@sveltejs/kit';
import {
	createDeckRecord,
	deleteDeck,
	removeDeckCard,
	updateDeck,
	updateDeckCard
} from '#lib/server/data/decks.ts';
import {
	addCatalogCardToDeck,
	changeDeckPrinting,
	importIntoDeck
} from '#lib/server/mtg/deck-builder.ts';
import { application } from '#lib/server/composition.ts';
import { DescriptionConflictError, DeckNotFoundError } from '#lib/server/data/decks.ts';
import { RequestConflictError } from '#lib/server/data/request-fingerprint.ts';
import { deckImportText, readDeckImportForm } from '#lib/server/mtg/deck-import.ts';
import { ValidationError } from '@spellbook/contracts/validation.ts';

type ActionEvent = Pick<RequestEvent, 'locals' | 'request'>;

function guarded<R>(action: (event: ActionEvent) => Promise<R>) {
	return async (event: ActionEvent) => {
		const { locals } = event;
		if (!locals.user) throw redirect(303, '/auth/login?returnTo=/mtg/decks');
		try {
			return await action(event);
		} catch (cause) {
			if (isRedirect(cause) || isHttpError(cause)) throw cause;
			if (
				cause &&
				typeof cause === 'object' &&
				'kind' in cause &&
				cause.kind === 'Unauthenticated'
			)
				throw redirect(303, '/auth/login?returnTo=/mtg/decks');
			if (cause instanceof DescriptionConflictError)
				return fail(409, {
					message: localizeMessage(locals.locale, cause.message),
					conflict: cause.latest
				});
			if (cause instanceof RequestConflictError)
				return fail(409, { message: localizeMessage(locals.locale, cause.message) });
			if (cause instanceof DeckNotFoundError)
				return fail(404, { message: localizeMessage(locals.locale, cause.message) });
			if (cause instanceof ValidationError)
				return fail(400, { message: localizeMessage(locals.locale, cause.message) });
			console.error('Deck action failed', cause);
			return fail(503, {
				message: translate(locals.locale, 'notice.The.deck.could.not.be.saved.Try.again')
			});
		}
	};
}

function field(form: FormData, name: string): string {
	return String(form.get(name) ?? '').trim();
}

function tokenPatch(form: FormData): DeckPatch | null {
	const patch: DeckPatch = { deckId: field(form, 'deckId') };
	const catalogCardId = field(form, 'catalogCardId');
	const op = field(form, 'op');
	switch (op) {
		case 'auto':
			patch.autoRefreshTokens = field(form, 'enabled') === 'true';
			return patch;
		case 'refresh':
			patch.tokenAction = { op };
			return patch;
		case 'reset':
		case 'remove':
			patch.tokenAction = { op, catalogCardId };
			return patch;
		case 'include':
			patch.tokenAction = { op, catalogCardId, included: field(form, 'included') === 'true' };
			return patch;
		case 'quantity': {
			const quantity = field(form, 'quantity');
			patch.tokenAction = {
				op,
				catalogCardId,
				quantity: /^\d+$/.test(quantity) ? Number(quantity) : -1
			};
			return patch;
		}
		default:
			return null;
	}
}

function updateDeckPatch(form: FormData): { patch: DeckPatch; detailsDraft: Record<string, unknown> } {
	const patch: DeckPatch = { deckId: field(form, 'deckId') };
	if (!form.has('nameBase') || field(form, 'name') !== field(form, 'nameBase'))
		patch.name = field(form, 'name');
	if (!form.has('formatBase') || field(form, 'format') !== field(form, 'formatBase'))
		patch.format = field(form, 'format');
	if (
		!form.has('descriptionBase') ||
		field(form, 'description') !== field(form, 'descriptionBase') ||
		form.has('rebaseDescription')
	) {
		patch.description = field(form, 'description');
		patch.descriptionRevision = field(
			form,
			form.has('rebaseDescription') ? 'rebaseDescription' : 'descriptionRevision'
		);
	}
	// Keep the submitted text and original bases for a native failed POST as well as enhancement.
	const detailsDraft = {
		deckId: patch.deckId,
		name: String(form.get('name') ?? ''),
		format: String(form.get('format') ?? ''),
		description: String(form.get('description') ?? ''),
		descriptionRevision: patch.descriptionRevision ?? field(form, 'descriptionRevision'),
		nameBase: form.has('nameBase') ? String(form.get('nameBase')) : undefined,
		formatBase: form.has('formatBase') ? String(form.get('formatBase')) : undefined,
		descriptionBase: form.has('descriptionBase') ? String(form.get('descriptionBase')) : undefined
	};
	return { patch, detailsDraft };
}

export const deckActions = {
	createDeck: guarded(async ({ request, locals }) => {
		const form = await request.formData();
		const assembled = form.get('assembled') === 'true' || form.get('assembled') === 'on';
		const createDraft = {
			name: String(form.get('name') ?? ''),
			description: String(form.get('description') ?? ''),
			format: String(form.get('format') ?? ''),
			assembled
		};
		let deck;
		try {
			deck = await createDeckRecord(locals.user!, {
				game: 'mtg',
				name: field(form, 'name'),
				description: field(form, 'description'),
				format: field(form, 'format'),
				assembled
			});
		} catch (cause) {
			if (cause instanceof ValidationError)
				return fail(400, { message: localizeMessage(locals.locale, cause.message), createDraft });
			throw cause;
		}
		throw redirect(303, `/mtg/decks?deck=${encodeURIComponent(deck.id)}`);
	}),
	toggleAssembled: guarded(async ({ request, locals }) => {
		const form = await request.formData();
		const nextAssembled = form.get('assembled') === 'true';
		const deck = await updateDeck(locals.user!, {
			deckId: field(form, 'deckId'),
			assembled: nextAssembled
		});
		if (!deck) return fail(404, { message: translate(locals.locale, 'notice.Deck.not.found') });
		return {
			success: true,
			message: translate(
				locals.locale,
				nextAssembled ? 'notice.Deck.marked.assembled' : 'notice.Deck.marked.draft'
			),
			savedDetails: deck
		};
	}),
	tokenSettings: guarded(async ({ request, locals }) => {
		const form = await request.formData();
		const patch = tokenPatch(form);
		if (!patch)
			return fail(400, { message: translate(locals.locale, 'deck.tokens.invalidAction') });
		try {
			const deck = await updateDeck(locals.user!, patch);
			return { success: true, savedDetails: deck };
		} catch (cause) {
			if (cause instanceof ValidationError)
				return fail(400, { message: translate(locals.locale, 'deck.tokens.invalidAction') });
			throw cause;
		}
	}),
	updateDeck: guarded(async ({ request, locals }) => {
		const form = await request.formData();
		const { patch, detailsDraft } = updateDeckPatch(form);
		try {
			const deck = await updateDeck(locals.user!, patch);
			if (!deck) return fail(404, { message: translate(locals.locale, 'notice.Deck.not.found') });
			return {
				success: true,
				message: translate(locals.locale, 'notice.Deck.details.saved'),
				savedDetails: deck
			};
		} catch (cause) {
			if (cause instanceof DescriptionConflictError)
				return fail(409, {
					message: localizeMessage(locals.locale, cause.message),
					conflict: cause.latest,
					detailsDraft
				});
			if (
				cause instanceof ValidationError &&
				!(cause instanceof DeckNotFoundError) &&
				!(cause instanceof RequestConflictError)
			)
				return fail(400, {
					message: localizeMessage(locals.locale, cause.message),
					detailsDraft
				});
			throw cause;
		}
	}),
	deleteDeck: guarded(async ({ request, locals }) => {
		const form = await request.formData();
		await deleteDeck(locals.user!, field(form, 'deckId'));
		throw redirect(303, '/mtg/decks');
	}),
	addCard: guarded(async ({ request, locals }) => {
		const form = await request.formData();
		await addCatalogCardToDeck(locals.user!, {
			deckId: field(form, 'deckId'),
			catalogCardId: field(form, 'catalogCardId'),
			quantity: Number(form.get('quantity') ?? 1),
			role: field(form, 'role'),
			requestId: field(form, 'requestId')
		});
		return { success: true, message: translate(locals.locale, 'notice.Card.added.to.deck') };
	}),
	changePrinting: guarded(async ({ request, locals }) => {
		const form = await request.formData();
		const mergeDraft = {
			entryId: field(form, 'entryId'),
			catalogCardId: field(form, 'catalogCardId'),
			quantity: Number(form.get('quantity')),
			role: field(form, 'role'),
			requestId: field(form, 'requestId')
		};
		const acknowledgement = await changeDeckPrinting(locals.user!, mergeDraft);
		return {
			success: true,
			message: translate(locals.locale, 'notice.Card.saved'),
			acknowledgement
		};
	}),
	updateCard: guarded(async ({ request, locals }) => {
		const form = await request.formData();
		const mergeDraft = {
			entryId: field(form, 'entryId'),
			quantity: Number(form.get('quantity')),
			role: field(form, 'role'),
			requestId: field(form, 'requestId'),
			delta: form.has('delta') ? Number(form.get('delta')) : undefined
		};
		await updateDeckCard(
			locals.user!,
			mergeDraft.entryId,
			mergeDraft.quantity,
			mergeDraft.role || undefined,
			mergeDraft.requestId,
			mergeDraft.delta,
			'web'
		);
		return { success: true, message: translate(locals.locale, 'notice.Card.updated') };
	}),
	removeCard: guarded(async ({ request, locals }) => {
		const form = await request.formData();
		await removeDeckCard(locals.user!, field(form, 'entryId'), field(form, 'requestId'));
		return {
			success: true,
			message: translate(locals.locale, 'notice.Card.removed.from.deck')
		};
	}),
	previewImport: guarded(async ({ request, locals }) => {
		const form = await readDeckImportForm(request);
		let text = field(form, 'text');
		try {
			text = await deckImportText(form);
			const snapshot = await application.decks.getDeck(locals.user!, field(form, 'deckId'));
			const deck = snapshot.decks.find((entry) => entry.id === field(form, 'deckId'));
			if (!deck) return fail(404, { message: translate(locals.locale, 'notice.Deck.not.found') });
			return {
				preview: await application.decks.previewMtgImport(locals.user!, text, deck.format),
				importText: text,
				importDraft: { text, requestId: field(form, 'requestId') }
			};
		} catch (cause) {
			if (cause instanceof ValidationError && !(cause instanceof DeckNotFoundError))
				return fail(400, {
					message: localizeMessage(locals.locale, cause.message),
					importDraft: { text, requestId: field(form, 'requestId') }
				});
			throw cause;
		}
	}),
	commitImport: guarded(async ({ request, locals }) => {
		const form = await readDeckImportForm(request);
		const text = field(form, 'text');
		if (!text || text.length > 100_000)
			return fail(400, {
				message: translate(locals.locale, 'notice.Paste.a.decklist.of.up.to.100.000.characters'),
				importDraft: {
					text: String(form.get('text') ?? ''),
					requestId: field(form, 'requestId')
				}
			});
		try {
			await importIntoDeck(locals.user!, {
				deckId: field(form, 'deckId'),
				text,
				requestId: field(form, 'requestId')
			});
		} catch (cause) {
			if (
				cause instanceof RequestConflictError ||
				(cause instanceof ValidationError && !(cause instanceof DeckNotFoundError))
			)
				return fail(cause instanceof RequestConflictError ? 409 : 400, {
					message: localizeMessage(locals.locale, cause.message),
					importDraft: {
						text: String(form.get('text') ?? ''),
						requestId: field(form, 'requestId')
					}
				});
			throw cause;
		}
		return {
			success: true,
			imported: true,
			message: translate(
				locals.locale,
				'notice.All.imported.cards.added.Matching.printing.and.role.quantities.were.increased.Deck.details.were.retained'
			)
		};
	}),
	copyReferenceDeck: guarded(async ({ request, locals }) => {
		const form = await request.formData();
		const referenceDeckId = field(form, 'referenceDeckId');
		if (!referenceDeckId) {
			return fail(400, { message: translate(locals.locale, 'deckDiscovery.copyFailed') });
		}
		const result = await application.decks.copyReferenceDeck(locals.user!, referenceDeckId);
		throw redirect(303, `/mtg/decks?deck=${encodeURIComponent(result.deck.id)}`);
	})
};
