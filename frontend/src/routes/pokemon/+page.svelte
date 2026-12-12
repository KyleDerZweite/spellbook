<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import PlannedGamePage from '#lib/components/games/PlannedGamePage.svelte';
	import { otherTCGCards } from '#lib/showcase/cards.ts';

	const cards = otherTCGCards.filter((card) => card.game === 'Pokémon');
</script>

<svelte:head>
	<title>{language.t('games.pokemon')} | Spellbook</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<PlannedGamePage name={language.t('games.pokemon')} {cards} />
