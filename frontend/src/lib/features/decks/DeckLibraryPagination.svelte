<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import type { DeckLibraryPage } from '@spellbook/contracts/deck-library.ts';

	let {
		enhanced,
		page,
		pageHref
	}: {
		enhanced: boolean;
		page: DeckLibraryPage;
		pageHref: (offset: number) => string;
	} = $props();

	const language = useLanguage();
</script>

{#if !enhanced}<nav aria-label={language.t('ui.Deck.Library.pages')}>
		{#if page.offset > 0}<a href={pageHref(Math.max(0, page.offset - page.limit))}>
				{language.t('ui.Previous')}
			</a>{/if}{#if page.offset + page.items.length < page.matchingTotal}<a
				href={pageHref(page.offset + page.limit)}
			>
				{language.t('ui.Next')}
			</a>{/if}
	</nav>{/if}

<style>
	nav {
		display: flex;
		gap: 1rem;
		margin-top: 1rem;
	}
	nav a {
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		padding: 0.5rem;
	}
</style>
