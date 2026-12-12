<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import GameSectionPlaceholder from '#lib/components/games/GameSectionPlaceholder.svelte';

	const name = language.t('games.pokemon');
	const heading = language.t('ui.Inventory');
</script>

<svelte:head>
	<title>{name} · {heading} | Spellbook</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<GameSectionPlaceholder game="pokemon" section="inventory" />
