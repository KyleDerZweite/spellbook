<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import GameHubPage from '#lib/components/games/GameHubPage.svelte';
</script>

<svelte:head>
	<title>{language.t('games.hub.title')} | Spellbook</title>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<GameHubPage />
