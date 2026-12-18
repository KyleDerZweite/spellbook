<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import { discoveryHref, type DiscoveryUrlState } from '#lib/decks/discovery-query.ts';

	let {
		urlState,
		totalPages,
		currentPage
	}: {
		urlState: DiscoveryUrlState;
		totalPages: number;
		currentPage: number;
	} = $props();

	const language = useLanguage();
</script>

{#if totalPages > 1}
	<nav class="discovery-pagination" aria-label={language.t('deckDiscovery.title')}>
		{#if currentPage > 1}
			<Button href={discoveryHref({ ...urlState, page: currentPage - 1 })} variant="secondary">
				{language.t('deckDiscovery.previousPage')}
			</Button>
		{/if}
		<span class="pagination-status">
			{language.t('deckDiscovery.pageStatus', {
				page: language.number(currentPage),
				pages: language.number(totalPages)
			})}
		</span>
		{#if currentPage < totalPages}
			<Button href={discoveryHref({ ...urlState, page: currentPage + 1 })} variant="secondary">
				{language.t('deckDiscovery.nextPage')}
			</Button>
		{/if}
	</nav>
{/if}

<style>
	.discovery-pagination {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-page-margin, 1rem);
	}
	.pagination-status {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
		font-variant-numeric: tabular-nums;
	}
</style>
