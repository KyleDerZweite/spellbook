<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import { DEFAULT_PHASE_RS_URL } from '#lib/phase-rs.ts';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const selectedDeck = $derived(controller.selectedDeck);
</script>

{#if selectedDeck}
	<noscript>
		<nav aria-label={language.t('ui.Deck.tasks')}>
			<a class="inline-flex items-center gap-1" href={controller.flowHref('create')}>
				<Plus size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.New.deck')}
			</a>
			· <a href={controller.flowHref('edit')}>{language.t('ui.Edit.details')}</a> ·
			<a href={controller.flowHref('import')}>{language.t('ui.Import.decklist')}</a>
			·
			<a href={`/mtg/decks/${selectedDeck.id}/export?format=json`}>
				{language.t('ui.Export.Spellbook.JSON')}
			</a>
			·
			<a href={`/mtg/decks/${selectedDeck.id}/export?format=csv`}>
				{language.t('ui.Export.CSV')}
			</a>
			· <a href={`/mtg/decks/${selectedDeck.id}/export`}>{language.t('ui.Export.Arena')}</a> ·
			<a href={`/mtg/decks/${selectedDeck.id}/export?format=dck`}>
				{language.t('ui.Export.dck')}
			</a>
			·
			<a href={`/mtg/decks/${selectedDeck.id}/export?format=dec`}>
				{language.t('ui.Export.dec')}
			</a>
			·
			<a href={`/mtg/decks/${selectedDeck.id}/export?format=simple`}>
				{language.t('ui.Export.simple.text')}
			</a>
			·
			<a href={DEFAULT_PHASE_RS_URL} target="_blank" rel="noopener noreferrer">
				{language.t('deck.phaseRs.action')}
			</a>
			· <a href={`/mtg/decks/${selectedDeck.id}/playtest`}>{language.t('playtest.title')}</a>
			· <a href={`/mtg/decks/${selectedDeck.id}/print`}>{language.t('ui.Print.deck')}</a> ·
			<a href={`/mtg/decks/${selectedDeck.id}/print/cards`}>
				{language.t('ui.Print.card.sheet.A4')}
			</a>
			·
			<a href={controller.flowHref('delete')}>{language.t('ui.Delete.deck')}</a>
			· <a href={controller.flowHref('search')}>{language.t('ui.Find.cards')}</a>
		</nav>
	</noscript>
{/if}
