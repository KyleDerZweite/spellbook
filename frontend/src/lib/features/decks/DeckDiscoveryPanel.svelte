<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import DeckDiscovery from '#lib/components/decks/DeckDiscovery.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
</script>

<DeckDiscovery
	deckId={controller.selectedDeck?.id}
	bind:query={() => controller.query, controller.setSearchQuery}
	bind:ownedOnly={controller.ownedOnly}
	bind:addRole={controller.addRole}
	bind:addQuantity={controller.addQuantity}
	cards={controller.catalogCards}
	owned={controller.ownedByCanonical}
	roles={controller.roles}
	busy={controller.busy}
	searching={controller.searching}
	searchError={language.message(controller.searchError)}
	requestId={controller.data.requestId}
	addAction={controller.action('addCard')}
	submit={controller.save}
	onSearch={controller.findCards}
	onInspect={controller.inspect}
	native={controller.data.flow === 'search'}
	printingHref={(id) => `${controller.flowHref('search')}&printing=${encodeURIComponent(id)}`}
/>
