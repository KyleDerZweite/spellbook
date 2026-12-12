<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { showcaseAsset } from '#lib/showcase/assets.ts';
	import type { Game } from '#lib/search/types.ts';

	const NAME_KEYS = {
		mtg: 'games.mtg',
		pokemon: 'games.pokemon',
		yugioh: 'games.yugioh',
		digimon: 'games.digimon'
	} as const satisfies Record<Game, string>;

	const GAMES: { slug: Game; pack: string; available: boolean }[] = [
		{ slug: 'mtg', pack: 'magic-pack.webp', available: true },
		{ slug: 'pokemon', pack: 'pokemon-pack.webp', available: false },
		{ slug: 'yugioh', pack: 'yugioh-pack.webp', available: false },
		{ slug: 'digimon', pack: 'digimon-pack.webp', available: false }
	];
</script>

<div class="game-hub">
	<h1>{language.t('games.hub.title')}</h1>
	<p class="body">{language.t('games.hub.body')}</p>
	<div class="game-grid">
		{#each GAMES as game (game.slug)}
			<a class="game-card" href={game.available ? `/${game.slug}/dashboard` : `/${game.slug}`}>
				<img src={showcaseAsset(game.pack)} alt="" width="300" height="400" loading="lazy" />
				<span class="game-name">{language.t(NAME_KEYS[game.slug])}</span>
				<span class="badge" class:badge-available={game.available}>
					{game.available ? language.t('games.available') : language.t('games.comingSoon')}
				</span>
			</a>
		{/each}
	</div>
</div>

<style>
	.game-hub {
		width: 100%;
		max-width: 64rem;
		margin: auto;
		padding: 2.5rem 1rem;
	}
	.game-hub h1 {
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
		margin: 0 0 1.5rem;
	}
	.game-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
		gap: 1rem;
	}
	.game-card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 1rem;
		border: 1px solid var(--color-border);
		border-radius: 1rem;
		background: var(--color-card);
		color: var(--color-text-primary);
		text-decoration: none;
	}
	.game-card:hover {
		border-color: var(--color-gold-dim);
	}
	.game-card img {
		width: 100%;
		height: auto;
		aspect-ratio: 3 / 4;
		object-fit: cover;
		border-radius: 0.5rem;
		background: var(--color-surface);
	}
	.game-name {
		font-family: var(--font-display);
		font-size: 1.05rem;
	}
	.badge {
		padding: 0.2rem 0.65rem;
		border: 1px solid var(--color-warning);
		border-radius: 999px;
		color: var(--color-warning);
		font-size: var(--text-meta);
		font-weight: 600;
	}
	.badge-available {
		border-color: var(--color-success);
		color: var(--color-success);
	}
</style>
