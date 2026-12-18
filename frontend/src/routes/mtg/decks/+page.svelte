<script lang="ts">
	import DeckRoute from '#lib/features/decks/DeckRoute.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<DeckRoute {data} {form} />
