import { goto, invalidate } from '$app/navigation';
import { page as routePage } from '$app/state';
import { demoSaveError } from '#lib/demo/conflict.ts';
import { mutateDemoDeck, type DemoDeck } from '#lib/demo/decks.ts';
import type { DeckSnapshot } from '@spellbook/contracts/decks.ts';
import type { CardDocument } from '#lib/search/types.ts';

type OwnedPrinting = DeckSnapshot['ownedPrintings'][number];

export interface DeckDataAdapterData {
	demoSession?: string | null;
	demoDeckChanged: boolean;
	demoAnalysisUnavailable: boolean;
	demoOwnedPrintings: readonly OwnedPrinting[] | null;
	demoWriteGeneration?: string;
}

export interface DemoInterceptSaveInput {
	operation: string;
	formData: FormData;
	session: string;
	generation: string | undefined;
	accountId: string | undefined;
	prepareDeck: () => { deckId: string; seed: DemoDeck | undefined };
	cancel: () => void;
	flow: string;
	flowHref: () => string;
	onDemoDisabled: () => void;
	onStart: () => void;
	onEnd: () => void;
	onError: (
		messageKey: 'demo.draftConflict' | 'demo.sessionChanged' | 'ui.Could.not.save.Try.again'
	) => void;
	onCreatedOrDeleted: () => void;
	onFlowEditClose: () => void;
	onInspectorClose: () => void;
}

export interface DeckDataAdapter {
	readonly isDemo: boolean;
	readonly canImport: boolean;
	readonly demoDeckChanged: boolean;
	readonly demoAnalysisUnavailable: boolean;
	readonly demoOwnedPrintings: readonly OwnedPrinting[] | null;
	readonly demoSession: string | null;
	applyRouteData(apply: () => void, invalidateLive: () => void): void;
	refresh(runLive: () => Promise<void>): Promise<void>;
	inspectOwned(card: CardDocument, readLive: () => Promise<void>): Promise<OwnedPrinting[] | null>;
	ownedByCanonical(
		saved: Record<string, number>,
		searchOwned: Record<string, number>
	): Map<string, number>;
	interceptSave(input: DemoInterceptSaveInput): boolean;
}

class LiveDeckDataAdapter implements DeckDataAdapter {
	readonly isDemo = false;
	readonly canImport = true;
	readonly demoSession = null;

	constructor(private readonly data: DeckDataAdapterData) {}

	get demoDeckChanged() {
		return this.data.demoDeckChanged;
	}
	get demoAnalysisUnavailable() {
		return this.data.demoAnalysisUnavailable;
	}
	get demoOwnedPrintings() {
		return this.data.demoOwnedPrintings;
	}

	applyRouteData(_apply: () => void, invalidateLive: () => void) {
		invalidateLive();
	}

	async refresh(runLive: () => Promise<void>) {
		await runLive();
	}

	async inspectOwned(_card: CardDocument, readLive: () => Promise<void>) {
		await readLive();
		return null;
	}

	ownedByCanonical(saved: Record<string, number>, searchOwned: Record<string, number>) {
		return new Map(Object.entries({ ...saved, ...searchOwned }));
	}

	interceptSave() {
		return false;
	}
}

class DemoDeckDataAdapter implements DeckDataAdapter {
	readonly isDemo = true;
	readonly canImport = false;

	constructor(private readonly data: DeckDataAdapterData & { demoSession: string }) {}

	get demoSession() {
		return this.data.demoSession;
	}
	get demoDeckChanged() {
		return this.data.demoDeckChanged;
	}
	get demoAnalysisUnavailable() {
		return this.data.demoAnalysisUnavailable;
	}
	get demoOwnedPrintings() {
		return this.data.demoOwnedPrintings;
	}

	applyRouteData(apply: () => void, _invalidateLive: () => void) {
		apply();
	}

	async refresh() {
		return;
	}

	async inspectOwned(card: CardDocument, readLive: () => Promise<void>) {
		const owned = this.demoOwnedPrintings;
		if (owned) return owned.filter((entry) => entry.canonicalCardId === card.oracle_id);
		await readLive();
		return null;
	}

	ownedByCanonical(saved: Record<string, number>, searchOwned: Record<string, number>) {
		const owned = this.demoOwnedPrintings;
		if (!owned) return new Map(Object.entries({ ...saved, ...searchOwned }));
		const totals = new Map<string, number>();
		for (const entry of owned)
			totals.set(entry.canonicalCardId, (totals.get(entry.canonicalCardId) ?? 0) + entry.quantity);
		return totals;
	}

	interceptSave(input: DemoInterceptSaveInput): boolean {
		input.cancel();
		if (input.operation === 'previewImport' || input.operation === 'commitImport') {
			input.onDemoDisabled();
			return true;
		}
		if (!input.accountId) return true;
		const { deckId, seed } = input.prepareDeck();
		void (async () => {
			input.onStart();
			try {
				await mutateDemoDeck({
					session: input.session,
					generation: input.generation,
					operation: input.operation,
					form: input.formData,
					accountId: input.accountId!,
					deckId,
					seed
				});
				if (routePage.data.demoSession !== input.session) return;
				if (input.operation === 'createDeck' || input.operation === 'deleteDeck') {
					input.onCreatedOrDeleted();
					await goto(
						input.operation === 'createDeck' ? `/mtg/decks?deck=${deckId}` : '/mtg/decks',
						{ invalidateAll: true }
					);
				} else {
					await invalidate('demo:decks');
					if (input.operation === 'updateDeck') {
						input.onFlowEditClose();
						if (input.flow === 'edit') await goto(input.flowHref());
					}
					if (input.operation === 'removeCard' || input.operation === 'changePrinting')
						input.onInspectorClose();
				}
			} catch (cause) {
				input.onError(demoSaveError(cause));
			} finally {
				input.onEnd();
			}
		})();
		return true;
	}
}

export function createDeckDataAdapter(data: DeckDataAdapterData): DeckDataAdapter {
	if (data.demoSession) {
		return new DemoDeckDataAdapter({ ...data, demoSession: data.demoSession });
	}
	return new LiveDeckDataAdapter(data);
}

export type { OwnedPrinting };
