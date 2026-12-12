<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { showcaseAsset } from '#lib/showcase/assets.ts';
	import type { OtherTCGCard } from '#lib/showcase/cards.ts';

	let { name, cards }: { name: string; cards: readonly OtherTCGCard[] } = $props();
</script>

<div class="planned-game">
	<p class="badge">{language.t('games.notAvailableYet')}</p>
	<h1>{name}</h1>
	<p class="body">{language.t('games.planned.body')}</p>
	{#if cards.length > 0}
		<div class="card-row">
			{#each cards as card (card.slug)}
				<figure>
					<img
						src={showcaseAsset(`${card.slug}.webp`)}
						alt={card.name}
						width={card.width}
						height={card.height}
						loading="lazy"
					/>
					<figcaption>{card.name}</figcaption>
				</figure>
			{/each}
		</div>
	{/if}
	<div class="actions">
		<a class="btn btn-primary" href="/mtg/search">{language.t('games.openMagicSearch')}</a>
		<a class="btn btn-ghost" href="/">{language.t('ui.Home')}</a>
	</div>
</div>

<style>
	.planned-game {
		width: 100%;
		max-width: 56rem;
		margin: auto;
		padding: 2.5rem 1rem;
	}
	.badge {
		display: inline-block;
		margin: 0 0 1rem;
		padding: 0.25rem 0.75rem;
		border: 1px solid var(--color-warning);
		border-radius: 999px;
		color: var(--color-warning);
		font-size: var(--text-meta);
		font-weight: 600;
	}
	.planned-game h1 {
		font-family: var(--font-display);
		font-size: var(--text-page-title);
		line-height: var(--text-page-title--line-height);
		font-weight: 650;
		letter-spacing: -0.045em;
		margin: 0 0 0.75rem;
	}
	.body {
		max-width: 62ch;
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		margin: 0;
	}
	.card-row {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
		margin: 1.5rem 0;
	}
	.card-row figure {
		width: 9.5rem;
		margin: 0;
	}
	.card-row img {
		width: 100%;
		height: auto;
		border: 1px solid var(--color-border);
		border-radius: 0.5rem;
	}
	.card-row figcaption {
		margin-top: 0.5rem;
		color: var(--color-text-muted);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
</style>
