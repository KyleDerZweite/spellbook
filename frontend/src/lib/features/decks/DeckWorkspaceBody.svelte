<script lang="ts">
	import DeckCardListPanel from './DeckCardListPanel.svelte';
	import DeckCatalogSidebar from './DeckCatalogSidebar.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
</script>

<div class="workspace">
	<DeckCardListPanel {controller} />
	<DeckCatalogSidebar {controller} />
</div>

<style>
	.workspace {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 20rem;
		gap: 2rem;
		align-items: start;
	}
	@media (max-width: 1200px) {
		.workspace {
			grid-template-columns: minmax(0, 1fr) 18rem;
			gap: 1.5rem;
		}
	}
	@media (max-width: 1000px) {
		.workspace {
			grid-template-columns: 1fr;
		}
	}
</style>
