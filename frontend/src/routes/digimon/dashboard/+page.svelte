<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import GameSectionPlaceholder from '#lib/components/games/GameSectionPlaceholder.svelte';

	const name = language.t('games.digimon');
	const heading = language.t('ui.Dashboard');
</script>

<svelte:head>
	<title>{name} · {heading} | Spellbook</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<GameSectionPlaceholder game="digimon" section="dashboard" />
