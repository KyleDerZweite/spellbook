<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import DeckDialog from '#lib/components/decks/DeckDialog.svelte';
	import DeckDiscoveryPanel from './DeckDiscoveryPanel.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
</script>

<DeckDialog
	title={language.t('ui.Find.cards')}
	description={language.t('ui.Search.the.catalog.for.this.deck')}
	native={controller.data.flow === 'search'}
	cancelHref={controller.flowHref()}
	pending={controller.busy}
	variant="import"
	bind:open={() => controller.searchOpen, controller.setSearchOpen}
	returnFocus={controller.searchTrigger}
>
	<DeckDiscoveryPanel {controller} />
</DeckDialog>
