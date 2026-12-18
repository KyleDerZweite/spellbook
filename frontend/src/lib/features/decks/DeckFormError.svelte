<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
</script>

{#if controller.saveError}<p class="notice" role="alert">
		{language.message(controller.saveError)}
	</p>{/if}

<style>
	.notice {
		display: flex;
		align-items: center;
		gap: 1rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		padding: 0.75rem 0;
	}
</style>
