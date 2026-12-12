<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { getSearchSession } from '#lib/search/session.svelte.ts';
	import { snapshot } from '$app/navigation';
	import LandingBackdrop from './LandingBackdrop.svelte';
	import LandingCommander from './LandingCommander.svelte';
	import SearchBar from '#lib/components/search/SearchBar.svelte';

	let { seed }: { seed: number } = $props();

	const search = getSearchSession();
	let query = $state('');
	snapshot({
		id: 'landing-card-search',
		capture: () => query,
		restore: (value) => (query = value)
	});
</script>

<div class="public-landing backdrop-family">
	<LandingBackdrop {seed} action={searchAction} deck={deckCard} />
</div>

{#snippet deckCard()}
	<LandingCommander />
{/snippet}

{#snippet searchAction()}
	<form
		class="landing-search"
		action="/mtg/search"
		method="GET"
		onsubmit={(event) => {
			event.preventDefault();
			search.open(query, event.currentTarget.querySelector('input') ?? undefined);
		}}
		role="search"
		aria-label={language.t('ui.Card.search')}
	>
		<SearchBar
			value={query}
			onInput={(value) => (query = value)}
			name="q"
			placeholder={language.t('ui.Search.cards')}
			submitLabel="Search cards"
		/>
	</form>
{/snippet}

<style>
	.public-landing {
		--landing-heading-weight: 400;
		--landing-deck-width: clamp(324px, 15vw, 384px);
		--landing-card-width: clamp(147px, 7vw, 180px);
		font-family: var(--font-body);
		display: flex;
		flex: 1;
		flex-direction: column;
		width: 100%;
		max-width: var(--layout-wide-width);
		margin: auto;
		padding: 2rem 2rem 0.5rem;
	}
	.backdrop-family {
		--backdrop-inset: 2rem;
		max-width: var(--layout-wide-width);
		padding-inline: var(--backdrop-inset);
	}
	.public-landing :global(h1) {
		font-weight: var(--landing-heading-weight, 500);
		font-synthesis: none;
	}
	.landing-search {
		width: min(100%, clamp(320px, 28vw, 480px));
	}
	@media (max-width: 1000px) {
		.public-landing {
			padding: 1.5rem;
		}
	}
	@media (max-width: 1100px) {
		.backdrop-family {
			--backdrop-inset: 1rem;
			padding-inline: var(--backdrop-inset);
		}
	}
	@media (max-width: 760px) {
		.public-landing {
			padding: 1.25rem 1rem 2rem;
		}
	}
	@media (max-width: 700px) {
		.backdrop-family {
			--backdrop-inset: 0.75rem;
			padding-inline: var(--backdrop-inset);
		}
	}
</style>
