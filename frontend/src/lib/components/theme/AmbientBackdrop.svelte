<script lang="ts">
	import { showcaseAsset } from '#lib/showcase/assets.ts';
	import { createLandingWall } from '#lib/showcase/landing-wall.ts';

	export type AmbientBackdropVariant = 'ribbon' | 'corner' | 'ornament';

	let { variant = 'ribbon' }: { variant?: AmbientBackdropVariant } = $props();

	// One deterministic composition; each variant uses only a few tiles.
	const wall = createLandingWall(17);
	const ribbonTiles = wall.tiles.slice(0, 5);
	const cornerTiles = wall.tiles.slice(5, 7);
</script>

<div class="ambient-backdrop" data-variant={variant} aria-hidden="true">
	{#if variant === 'ribbon'}
		<div class="ribbon">
			{#each ribbonTiles as tile, index (index)}
				<img
					src={showcaseAsset(tile.filename)}
					alt=""
					width={tile.width}
					height={tile.height}
					decoding="async"
					class="ribbon-card"
					style:--tile-angle={`${tile.angle}deg`}
					style:--tile-order={index}
				/>
			{/each}
		</div>
	{:else if variant === 'corner'}
		{#each cornerTiles as tile, index (index)}
			<img
				src={showcaseAsset(tile.filename)}
				alt=""
				width={tile.width}
				height={tile.height}
				decoding="async"
				class="corner-card corner-card--{index}"
				style:--tile-angle={`${tile.angle}deg`}
			/>
		{/each}
	{:else}
		<div class="ornament">
			<span class="ornament-wash"></span>
			<span class="ornament-grid"></span>
			<span class="ornament-ring ornament-ring--outer"></span>
			<span class="ornament-ring ornament-ring--inner"></span>
			<span class="ornament-arc"></span>
		</div>
	{/if}
	<span class="scrim"></span>
</div>

<style>
	.ambient-backdrop {
		position: absolute;
		inset: 0;
		z-index: 0;
		overflow: hidden;
		pointer-events: none;
		background: var(--color-background);
		transition: opacity 220ms ease;
	}
	.scrim {
		position: absolute;
		inset: 0;
		background: var(--backdrop-scrim);
		-webkit-mask-image: var(--backdrop-corner-mask);
		mask-image: var(--backdrop-corner-mask);
		-webkit-mask-composite: source-in;
		mask-composite: intersect;
	}

	/* A single diagonal band of cards tucked into one edge. */
	.ribbon {
		position: absolute;
		top: 50%;
		right: -14%;
		display: flex;
		gap: clamp(0.6rem, 1.2vw, 1rem);
		width: min(72%, 46rem);
		transform: translateY(-50%) rotate(-16deg);
		opacity: calc(var(--backdrop-image-opacity) * 1.15);
		mask-image:
			linear-gradient(to right, transparent, black 22%, black 82%, transparent),
			linear-gradient(to bottom, transparent, black 10%, black 90%, transparent);
		mask-composite: intersect;
		animation: ambient-ribbon 34s ease-in-out infinite alternate;
	}
	.ribbon-card {
		flex: 1;
		min-width: 0;
		aspect-ratio: 440 / 614;
		height: auto;
		object-fit: cover;
		border-radius: 0.75rem;
		rotate: var(--tile-angle);
		box-shadow: 0 14px 32px #0004;
	}

	/* Two oversized cards cropped deep into opposing corners, leaving the center clear. */
	.corner-card {
		position: absolute;
		height: auto;
		object-fit: cover;
		border-radius: 0.85rem;
		box-shadow: 0 18px 40px #0005;
		opacity: calc(var(--backdrop-image-opacity) * 0.95);
		rotate: var(--tile-angle);
	}
	.corner-card--0 {
		top: -5.5rem;
		right: -3.5rem;
		width: clamp(9rem, 17vw, 13rem);
		rotate: 9deg;
		animation: ambient-float 28s ease-in-out infinite alternate;
	}
	.corner-card--1 {
		bottom: -6rem;
		left: -3.5rem;
		width: clamp(10rem, 18vw, 14rem);
		rotate: -11deg;
		animation: ambient-float 31s ease-in-out -12s infinite alternate-reverse;
	}

	/* No artwork: palette wash, fine diagonal grid and slow concentric rings. */
	.ornament {
		position: absolute;
		inset: 0;
	}
	.ornament-wash {
		position: absolute;
		inset: -20%;
		background:
			radial-gradient(
				circle at 82% 12%,
				color-mix(in srgb, var(--color-primary) 26%, transparent),
				transparent 46%
			),
			radial-gradient(
				circle at 12% 88%,
				color-mix(in srgb, var(--color-accent) 18%, transparent),
				transparent 42%
			),
			radial-gradient(
				circle at 55% 55%,
				color-mix(in srgb, var(--color-primary) 12%, transparent),
				transparent 55%
			);
		opacity: 0.85;
	}
	.ornament-grid {
		position: absolute;
		inset: 0;
		background-image:
			repeating-linear-gradient(
				45deg,
				color-mix(in srgb, var(--color-border-strong) 32%, transparent) 0 1px,
				transparent 1px 44px
			),
			repeating-linear-gradient(
				-45deg,
				color-mix(in srgb, var(--color-border-strong) 22%, transparent) 0 1px,
				transparent 1px 44px
			);
		mask-image: radial-gradient(circle at 70% 18%, black, transparent 68%);
	}
	.ornament-ring {
		position: absolute;
		border-radius: 999px;
		border: 1px solid color-mix(in srgb, var(--color-primary) 34%, transparent);
	}
	.ornament-ring--outer {
		top: -18rem;
		right: -12rem;
		width: 36rem;
		height: 36rem;
		border-right-color: transparent;
		border-bottom-color: transparent;
		animation: ambient-spin 140s linear infinite;
	}
	.ornament-ring--inner {
		top: -8rem;
		right: -2rem;
		width: 18rem;
		height: 18rem;
		border-left-color: transparent;
		border-top-color: color-mix(in srgb, var(--color-accent) 36%, transparent);
		animation: ambient-spin 100s linear infinite reverse;
	}
	.ornament-arc {
		position: absolute;
		bottom: -14rem;
		left: -10rem;
		width: 30rem;
		height: 30rem;
		border-radius: 999px;
		border: 1px dashed color-mix(in srgb, var(--color-primary) 28%, transparent);
		animation: ambient-spin 170s linear infinite;
	}

	@keyframes ambient-ribbon {
		from {
			transform: translateY(calc(-50% - 0.75rem)) rotate(-16deg);
		}
		to {
			transform: translateY(calc(-50% + 0.75rem)) rotate(-14deg);
		}
	}
	@keyframes ambient-float {
		from {
			translate: 0 0;
		}
		to {
			translate: 0 0.9rem;
		}
	}
	@keyframes ambient-spin {
		to {
			transform: rotate(360deg);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ribbon,
		.corner-card,
		.ornament-ring,
		.ornament-arc {
			animation: none;
		}
	}
	@media (prefers-reduced-transparency: reduce) {
		/* No artwork at all: fall back to a clean opaque page background. */
		.ribbon,
		.corner-card,
		.ornament {
			display: none;
		}
		.scrim {
			background: var(--color-background);
		}
	}
	@media (max-width: 700px) {
		.corner-card--1 {
			display: none;
		}
		.ribbon {
			width: 96%;
			right: -34%;
		}
	}
</style>
