<script lang="ts">
	import { onMount } from 'svelte';
	import { useLanguage } from '#lib/i18n/context.ts';
	import { page } from '$app/state';
	import { NO_INDEX_ROBOTS_TAG, pageMetadata } from '#lib/seo/site.ts';
	import AmbientBackdrop from '#lib/components/theme/AmbientBackdrop.svelte';
	import GameSlotMark from '#lib/components/theme/GameSlotMark.svelte';
	import { showcaseAsset } from '#lib/showcase/assets.ts';
	import { createLandingWall } from '#lib/showcase/landing-wall.ts';
	import appCssRaw from '../../app.css?raw';
	import palettesCssRaw from '../../lib/theme/palettes.css?raw';
	import { contrastRatio, parseColor } from '#lib/theme/contrast.ts';
	import {
		GAME_RAMP_TOKENS,
		GAME_SLOT_SHAPES,
		PALETTE_GAMES,
		PALETTE_NAME_KEYS,
		PALETTE_SLOT_KEYS,
		type PaletteGame
	} from '#lib/theme/palette.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import Select from '#lib/components/ui/select/Select.svelte';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import Check from '@lucide/svelte/icons/check';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Copy from '@lucide/svelte/icons/copy';
	import Download from '@lucide/svelte/icons/download';
	import Grid3x3 from '@lucide/svelte/icons/grid-3x3';
	import Info from '@lucide/svelte/icons/info';
	import Layers from '@lucide/svelte/icons/layers';
	import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
	import PaletteIcon from '@lucide/svelte/icons/palette';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/x';

	const language = useLanguage();

	const meta = $derived(
		pageMetadata({
			origin: page.url.origin,
			path: '/design-system',
			title: language.t('design.meta.title'),
			description: language.t('design.meta.description')
		})
	);

	const toc = [
		{ href: '#principles', key: 'design.nav.foundations' },
		{ href: '#color', key: 'design.nav.color' },
		{ href: '#palettes', key: 'design.nav.palettes' },
		{ href: '#typography', key: 'design.nav.typography' },
		{ href: '#layout', key: 'design.nav.layout' },
		{ href: '#components', key: 'design.nav.components' },
		{ href: '#guidelines', key: 'design.nav.guidelines' }
	] as const;

	const colorGroups = [
		{
			key: 'design.color.surfaces',
			tokens: [
				'--color-background',
				'--color-surface',
				'--color-surface-raised',
				'--color-card',
				'--color-muted'
			]
		},
		{
			key: 'design.color.text',
			tokens: ['--color-foreground', '--color-text-secondary', '--color-muted-foreground']
		},
		{
			key: 'design.color.lines',
			tokens: ['--color-border', '--color-border-strong', '--color-input', '--color-ring']
		},
		{
			key: 'design.color.semantic',
			tokens: ['--color-destructive', '--color-success', '--color-warning', '--color-info']
		},
		{
			key: 'design.color.viz',
			tokens: [
				'--color-chart-primary',
				'--color-chart-dashboard-accent',
				'--color-chart-track',
				'--color-chart-teal',
				'--color-chart-rose',
				'--color-chart-indigo'
			]
		}
	] as const;

	const spacing = [
		{ token: '--space-control-inline', px: '4px' },
		{ token: '--space-control-gap', px: '8px' },
		{ token: '--space-toolbar-group', px: '12px' },
		{ token: '--space-page-margin', px: '16px' },
		{ token: '--space-section', px: '24px' },
		{ token: '--space-section-lg', px: '32px' }
	] as const;

	const typeScale = [
		{ token: '--text-display', size: '2.5rem / 2.75rem', role: 'design.type.role.display' },
		{ token: '--text-page-title', size: '1.75rem / 2.125rem', role: 'design.type.role.page' },
		{
			token: '--text-section-title',
			size: '1.25rem / 1.75rem',
			role: 'design.type.role.section'
		},
		{ token: '--text-body', size: '1rem / 1.5rem', role: 'design.type.role.body' },
		{
			token: '--text-body-compact',
			size: '0.875rem / 1.375rem',
			role: 'design.type.role.compact'
		},
		{ token: '--text-control', size: '0.875rem / 1.25rem', role: 'design.type.role.control' },
		{ token: '--text-meta', size: '0.75rem / 1rem', role: 'design.type.role.meta' }
	] as const;

	const contrastPairs = [
		{
			key: 'design.palettes.contrast.primary',
			fg: '--color-primary-foreground',
			bg: '--color-primary',
			min: 4.5
		},
		{
			key: 'design.palettes.contrast.text',
			fg: '--color-foreground',
			bg: '--color-background',
			min: 4.5
		},
		{
			key: 'design.palettes.contrast.ring',
			fg: '--color-ring',
			bg: '--color-background',
			min: 3
		},
		{ key: 'design.palettes.contrast.ramp.1', fg: '--color-game-1', bg: '--color-card', min: 3 },
		{ key: 'design.palettes.contrast.ramp.2', fg: '--color-game-2', bg: '--color-card', min: 3 },
		{ key: 'design.palettes.contrast.ramp.3', fg: '--color-game-3', bg: '--color-card', min: 3 },
		{ key: 'design.palettes.contrast.ramp.4', fg: '--color-game-4', bg: '--color-card', min: 3 },
		{ key: 'design.palettes.contrast.ramp.5', fg: '--color-game-5', bg: '--color-card', min: 3 }
	] as const;

	const sortOptions = $derived([
		{ value: 'name', label: language.t('design.components.forms.optionName') },
		{ value: 'price', label: language.t('design.components.forms.optionPrice') }
	]);

	const referenceTile = createLandingWall(17).tiles[0];
	const distributionShares = [40, 25, 15, 12, 8] as const;

	let sortValue = $state('name');
	let palette = $state<PaletteGame>('mtg');
	let paletteRoot = $state<HTMLElement>();
	// Static token values parsed from the CSS source of truth, so swatches and
	// contrast checks render real values on the server instead of a dash.
	function parseVarBlock(block: string): Record<string, string> {
		return Object.fromEntries(
			[...block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [
				name,
				value.trim()
			])
		);
	}
	function blockVars(css: string, pattern: RegExp): Record<string, string> {
		const match = css.match(pattern);
		return match ? parseVarBlock(match[1]) : {};
	}
	const staticBase = {
		dark: blockVars(appCssRaw, /@theme\s*\{([\s\S]*?)\n\}/),
		light: blockVars(appCssRaw, /html\.light\s*\{([\s\S]*?)\n\}/)
	};
	const staticPalettes: Record<
		'dark' | 'light',
		Partial<Record<PaletteGame, Record<string, string>>>
	> = { dark: {}, light: {} };
	for (const [, selector, body] of palettesCssRaw.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		const game = selector.match(/data-palette='(\w+)'/)?.[1] as PaletteGame | undefined;
		if (!game) continue;
		staticPalettes[selector.trim().startsWith('.light') ? 'light' : 'dark'][game] =
			parseVarBlock(body);
	}
	function staticTokenValues(game: PaletteGame, light: boolean): Record<string, string> {
		const mode = light ? 'light' : 'dark';
		return { ...staticBase[mode], ...(staticPalettes[mode][game] ?? {}) };
	}

	let resolved = $state<Record<string, string>>(staticTokenValues('mtg', false));
	let copiedToken = $state<string | null>(null);
	let copyTimeout: number | undefined;

	const paletteTokens = [
		'--color-primary',
		'--color-primary-hover',
		'--color-primary-foreground',
		'--color-accent',
		'--color-ring',
		...GAME_RAMP_TOKENS
	] as const;

	function syncTokens() {
		const source = paletteRoot ?? document.documentElement;
		const style = getComputedStyle(source);
		const statics = staticTokenValues(
			palette,
			document.documentElement.classList.contains('light')
		);
		const next: Record<string, string> = {};
		for (const group of colorGroups) {
			for (const token of group.tokens)
				next[token] = style.getPropertyValue(token).trim() || statics[token] || '';
		}
		for (const token of paletteTokens)
			next[token] = style.getPropertyValue(token).trim() || statics[token] || '';
		resolved = next;
	}

	const contrastChecks = $derived.by(() =>
		contrastPairs.map((pair) => {
			const foreground = parseColor(resolved[pair.fg] ?? '');
			const background = parseColor(resolved[pair.bg] ?? '');
			const ratio =
				foreground && background
					? Math.round(contrastRatio(foreground, background) * 100) / 100
					: null;
			return { ...pair, ratio, passes: ratio === null ? null : ratio >= pair.min };
		})
	);

	async function copyToken(token: string) {
		try {
			await navigator.clipboard.writeText(`var(${token})`);
			copiedToken = token;
			window.clearTimeout(copyTimeout);
			copyTimeout = window.setTimeout(() => (copiedToken = null), 1600);
		} catch {
			copiedToken = null;
		}
	}

	$effect(() => {
		// Re-read tokens after a palette or theme switch changes computed values.
		palette;
		paletteRoot;
		syncTokens();
	});

	onMount(() => {
		window.addEventListener('spellbook:theme-changed', syncTokens);
		return () => {
			window.removeEventListener('spellbook:theme-changed', syncTokens);
			window.clearTimeout(copyTimeout);
		};
	});
</script>

<svelte:head>
	<title>{meta.title}</title>
	<meta name="description" content={meta.description} />
	<meta name="robots" content={NO_INDEX_ROBOTS_TAG} />
	<meta property="og:title" content={meta.title} />
	<meta property="og:description" content={meta.description} />
	<meta property="og:url" content={meta.url} />
	<meta property="og:type" content="website" />
	<meta name="twitter:card" content="summary" />
	<meta name="twitter:title" content={meta.title} />
	<meta name="twitter:description" content={meta.description} />
</svelte:head>

<div class="workspace-container design-page" bind:this={paletteRoot} data-palette={palette}>
	<div class="design-ambient" aria-hidden="true"><AmbientBackdrop variant="corner" /></div>
	<header class="design-hero">
		<div class="design-hero-grid" aria-hidden="true"></div>
		<div class="design-hero-copy">
			<p class="design-eyebrow">{language.t('design.eyebrow')}</p>
			<h1 class="design-title">{language.t('design.title')}</h1>
			<p class="design-lead">{language.t('design.lead')}</p>
			<p class="design-hero-meta">
				<span>{language.t('design.status.version')}</span>
				<span>{language.t('design.status.scope')}</span>
				<span>{language.t('design.status.indexing')}</span>
			</p>
			<div
				class="design-palette-switch"
				role="group"
				aria-label={language.t('design.palettes.label')}
			>
				<span class="design-mono-label">{language.t('design.palettes.label')}</span>
				<div class="design-palette-options">
					{#each PALETTE_GAMES as game (game)}
						<button
							type="button"
							class="design-palette-option"
							data-palette={game}
							aria-pressed={palette === game}
							onclick={() => (palette = game)}
						>
							<span class="design-palette-dot" aria-hidden="true"></span>
							{language.t(PALETTE_NAME_KEYS[game])}
						</button>
					{/each}
				</div>
			</div>
		</div>
		<aside class="design-hero-card">
			<div class="design-hero-card-row">
				<span class="design-mono-label">display</span>
				<code>Marcellus</code>
			</div>
			<div class="design-hero-card-row">
				<span class="design-mono-label">interface</span>
				<code>IBM Plex Sans</code>
			</div>
			<div class="design-hero-card-row">
				<span class="design-mono-label">data</span>
				<code>IBM Plex Mono</code>
			</div>
			<div class="design-hero-card-rule"></div>
			<div class="design-hero-card-row">
				<span class="design-mono-label">signal</span>
				<span class="design-signal-dot" aria-hidden="true"></span>
				<code>var(--color-primary)</code>
			</div>
			<div class="design-hero-card-row">
				<span class="design-mono-label">radius</span>
				<code>8 · 12 · 16 · dot</code>
			</div>
		</aside>
	</header>

	<div class="design-layout">
		<nav class="design-toc" aria-label={language.t('design.toc')}>
			<p class="design-toc-title">{language.t('design.toc')}</p>
			<a href="#principles">{language.t('design.nav.foundations')}</a>
			<a href="#color">{language.t('design.nav.color')}</a>
			<a href="#palettes">{language.t('design.nav.palettes')}</a>
			<a href="#typography">{language.t('design.nav.typography')}</a>
			<a href="#layout">{language.t('design.nav.layout')}</a>
			<a href="#components">{language.t('design.nav.components')}</a>
			<a href="#guidelines">{language.t('design.nav.guidelines')}</a>
		</nav>

		<div class="design-content">
			<section id="principles" class="design-section" aria-labelledby="principles-title">
				<div class="design-section-head">
					<p class="design-section-index">01</p>
					<div>
						<h2 id="principles-title" class="design-section-title">
							{language.t('design.principles.title')}
						</h2>
						<p class="design-section-lead">{language.t('design.principles.lead')}</p>
					</div>
				</div>
				<div class="design-principles">
					<article class="design-principle">
						<header class="design-principle-head">
							<span class="design-principle-icon"><Layers size={16} aria-hidden="true" /></span>
							<span class="design-principle-number">01</span>
						</header>
						<h3>{language.t('design.principle.neutral.title')}</h3>
						<p>{language.t('design.principle.neutral.body')}</p>
					</article>
					<article class="design-principle design-principle--signal">
						<header class="design-principle-head">
							<span class="design-principle-icon">
								<MousePointerClick size={16} aria-hidden="true" />
							</span>
							<span class="design-principle-number">02</span>
						</header>
						<h3>{language.t('design.principle.signal.title')}</h3>
						<p>{language.t('design.principle.signal.body')}</p>
					</article>
					<article class="design-principle">
						<header class="design-principle-head">
							<span class="design-principle-icon">
								<PaletteIcon size={16} aria-hidden="true" />
							</span>
							<span class="design-principle-number">03</span>
						</header>
						<h3>{language.t('design.principle.content.title')}</h3>
						<p>{language.t('design.principle.content.body')}</p>
					</article>
					<article class="design-principle">
						<header class="design-principle-head">
							<span class="design-principle-icon"><Grid3x3 size={16} aria-hidden="true" /></span>
							<span class="design-principle-number">04</span>
						</header>
						<h3>{language.t('design.principle.density.title')}</h3>
						<p>{language.t('design.principle.density.body')}</p>
					</article>
				</div>
			</section>

			<section id="color" class="design-section" aria-labelledby="color-title">
				<div class="design-section-head">
					<p class="design-section-index">02</p>
					<div>
						<h2 id="color-title" class="design-section-title">
							{language.t('design.color.title')}
						</h2>
						<p class="design-section-lead">{language.t('design.color.lead')}</p>
					</div>
				</div>
				<p class="sr-only" role="status" aria-live="polite">
					{#if copiedToken}{language.t('design.color.copied')}: var({copiedToken}){/if}
				</p>
				<div class="design-color-groups">
					{#each colorGroups as group (group.key)}
						<div class="design-color-group">
							<h3 class="design-subtitle">{language.t(group.key)}</h3>
							<div class="design-swatches">
								{#each group.tokens as token (token)}
									<div class="design-swatch">
										<span
											class="design-swatch-chip"
											style="background-color: var({token})"
											aria-hidden="true"
										></span>
										<div class="design-swatch-meta">
											<code class="design-swatch-name">{token}</code>
											<span class="design-swatch-value">{resolved[token] || '—'}</span>
										</div>
										<button
											type="button"
											class="design-copy"
											aria-label="{language.t('design.color.copy')}: {token}"
											title={language.t('design.color.copy')}
											onclick={() => copyToken(token)}
										>
											{#if copiedToken === token}
												<Check size={14} aria-hidden="true" />
											{:else}
												<Copy size={14} aria-hidden="true" />
											{/if}
										</button>
									</div>
								{/each}
							</div>
						</div>
					{/each}
				</div>
			</section>

			<section id="palettes" class="design-section" aria-labelledby="palettes-title">
				<div class="design-section-head">
					<p class="design-section-index">03</p>
					<div>
						<h2 id="palettes-title" class="design-section-title">
							{language.t('design.palettes.title')}
						</h2>
						<p class="design-section-lead">{language.t('design.palettes.lead')}</p>
					</div>
				</div>
				<div class="design-palette-grid">
					{#each PALETTE_GAMES as game (game)}
						<article class="design-palette-card" data-palette={game} data-active={palette === game}>
							<header class="design-palette-card-head">
								<h3 class="design-subtitle">{language.t(PALETTE_NAME_KEYS[game])}</h3>
								<button
									type="button"
									class="design-palette-apply"
									aria-pressed={palette === game}
									onclick={() => (palette = game)}
								>
									{palette === game
										? language.t('design.palettes.active')
										: language.t('design.palettes.use')}
								</button>
							</header>
							<p class="design-palette-note">
								{language.t(`design.palettes.${game}.note`)}
							</p>
							<div class="design-palette-preview">
								<Button variant="default">
									<Plus size={16} aria-hidden="true" />
									{language.t('design.palettes.sample')}
								</Button>
								<Button variant="secondary">
									{language.t('design.palettes.secondary')}
								</Button>
								<button type="button" class="btn btn-secondary design-focus-sample">
									{language.t('design.palettes.focusSample')}
								</button>
							</div>
							<div class="design-ramp">
								{#each GAME_RAMP_TOKENS as token, index (token)}
									<div class="design-ramp-slot">
										<span
											class="design-ramp-chip"
											style="background-color: var({token})"
											aria-hidden="true"
										></span>
										<span class="design-ramp-label">
											{language.t(PALETTE_SLOT_KEYS[game][index])}
										</span>
									</div>
								{/each}
							</div>
						</article>
					{/each}
				</div>
				<article class="design-demo-card">
					<h3 class="design-demo-title">
						{language.t('design.palettes.contrast.title')}
						<span class="design-palette-current">{language.t(PALETTE_NAME_KEYS[palette])}</span>
					</h3>
					<p class="design-demo-note">{language.t('design.palettes.contrast.lead')}</p>
					<ul class="design-contrast-list">
						{#each contrastChecks as check (check.key)}
							<li class="design-contrast-row">
								<span class="design-contrast-pair">
									<span
										class="design-contrast-sample"
										style="background-color: var({check.bg}); color: var({check.fg});"
										aria-hidden="true"
									>
										Aa
									</span>
									<span>{language.t(check.key)}</span>
								</span>
								<span class="design-contrast-values">
									<code>
										{check.ratio === null ? '—' : `${check.ratio.toFixed(2)}:1`}
									</code>
									<span class="design-contrast-status" data-passes={check.passes}>
										{check.passes === null
											? ''
											: check.passes
												? language.t('design.palettes.contrast.pass')
												: language.t('design.palettes.contrast.fail')}
									</span>
									<span class="design-contrast-min">≥ {check.min}:1</span>
								</span>
							</li>
						{/each}
					</ul>
				</article>
			</section>

			<section id="typography" class="design-section" aria-labelledby="typography-title">
				<div class="design-section-head">
					<p class="design-section-index">04</p>
					<div>
						<h2 id="typography-title" class="design-section-title">
							{language.t('design.type.title')}
						</h2>
						<p class="design-section-lead">{language.t('design.type.lead')}</p>
					</div>
				</div>
				<div class="design-type-specimens">
					<article class="design-specimen">
						<header class="design-specimen-head">
							<span class="design-specimen-label">{language.t('design.type.display.label')}</span>
							<code>--font-display</code>
						</header>
						<p class="design-sample-display">Spellbook</p>
						<p class="design-specimen-note">{language.t('design.type.display.note')}</p>
					</article>
					<article class="design-specimen">
						<header class="design-specimen-head">
							<span class="design-specimen-label">{language.t('design.type.interface.label')}</span>
							<code>--font-body</code>
						</header>
						<p class="design-sample-interface">
							{language.t('design.type.interface.sample')}
						</p>
						<p class="design-specimen-note">{language.t('design.type.interface.note')}</p>
					</article>
					<article class="design-specimen">
						<header class="design-specimen-head">
							<span class="design-specimen-label">{language.t('design.type.mono.label')}</span>
							<code>--font-mono</code>
						</header>
						<p class="design-sample-mono">
							€62.70 · 101 / 75 · NEC · NM · 12/16/2026 23:24 · Ctrl + K
						</p>
						<p class="design-specimen-note">{language.t('design.type.mono.note')}</p>
					</article>
				</div>
				<div class="design-table-wrap">
					<table class="design-table">
						<thead>
							<tr>
								<th scope="col">{language.t('design.type.token')}</th>
								<th scope="col">{language.t('design.type.size')}</th>
								<th scope="col">{language.t('design.type.role')}</th>
							</tr>
						</thead>
						<tbody>
							{#each typeScale as row (row.token)}
								<tr>
									<td><code>{row.token}</code></td>
									<td class="design-tabular">{row.size}</td>
									<td>{language.t(row.role)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
			</section>

			<section id="layout" class="design-section" aria-labelledby="layout-title">
				<div class="design-section-head">
					<p class="design-section-index">05</p>
					<div>
						<h2 id="layout-title" class="design-section-title">
							{language.t('design.layout.title')}
						</h2>
						<p class="design-section-lead">{language.t('design.layout.lead')}</p>
					</div>
				</div>
				<div class="design-layout-grid">
					<article class="design-demo-card">
						<h3 class="design-demo-title">{language.t('design.layout.spacing')}</h3>
						<div class="design-spacing-list">
							{#each spacing as item (item.token)}
								<div class="design-spacing-row">
									<span class="design-spacing-bar" style="width: {item.px}"></span>
									<code>{item.token}</code>
									<span class="design-spacing-value">{item.px}</span>
								</div>
							{/each}
						</div>
					</article>
					<article class="design-demo-card">
						<h3 class="design-demo-title">{language.t('design.layout.radius')}</h3>
						<div class="design-radius-row">
							<div class="design-radius-item">
								<span class="design-radius-box design-radius-box--control"></span>
								<span>{language.t('design.layout.radius.control')}</span>
								<code>8px</code>
							</div>
							<div class="design-radius-item">
								<span class="design-radius-box design-radius-box--card"></span>
								<span>{language.t('design.layout.radius.card')}</span>
								<code>12px</code>
							</div>
							<div class="design-radius-item">
								<span class="design-radius-box design-radius-box--panel"></span>
								<span>{language.t('design.layout.radius.panel')}</span>
								<code>16px</code>
							</div>
							<div class="design-radius-item">
								<span class="design-radius-box design-radius-box--pill"></span>
								<span>{language.t('design.layout.radius.pill')}</span>
								<code>999px</code>
							</div>
						</div>
						<div class="design-rule"></div>
						<h3 class="design-demo-title">{language.t('design.layout.targets')}</h3>
						<div class="design-targets">
							<span class="design-target design-target--standard">44</span>
							<span class="design-target design-target--compact">40</span>
							<p>{language.t('design.layout.targets.body')}</p>
						</div>
					</article>
					<article class="design-demo-card">
						<h3 class="design-demo-title">{language.t('design.layout.container')}</h3>
						<div class="design-container-demo" aria-hidden="true">
							<span></span><span></span><span></span>
						</div>
						<p class="design-demo-note">{language.t('design.layout.container.body')}</p>
						<div class="design-rule"></div>
						<h3 class="design-demo-title">{language.t('design.layout.breakpoints')}</h3>
						<ul class="design-breakpoints">
							<li><code>≥ 1024</code>{language.t('design.layout.breakpoints.desktop')}</li>
							<li><code>≤ 700</code>{language.t('design.layout.breakpoints.mobile')}</li>
							<li><code>≤ 1150</code>{language.t('design.layout.breakpoints.stack')}</li>
						</ul>
					</article>
				</div>
			</section>

			<section id="components" class="design-section" aria-labelledby="components-title">
				<div class="design-section-head">
					<p class="design-section-index">06</p>
					<div>
						<h2 id="components-title" class="design-section-title">
							{language.t('design.components.title')}
						</h2>
						<p class="design-section-lead">{language.t('design.components.lead')}</p>
					</div>
				</div>
				<div class="design-components">
					<article class="design-demo-card design-demo-card--wide">
						<h3 class="design-demo-title">{language.t('design.components.buttons')}</h3>
						<p class="design-demo-note">{language.t('design.components.buttons.note')}</p>
						<div class="design-demo-row">
							<Button variant="default">
								<Plus size={16} aria-hidden="true" />
								{language.t('design.components.buttons.primary')}
							</Button>
							<Button variant="secondary">
								<Download size={16} aria-hidden="true" />
								{language.t('design.components.buttons.secondary')}
							</Button>
							<Button variant="ghost">
								<SlidersHorizontal size={16} aria-hidden="true" />
								{language.t('design.components.buttons.ghost')}
							</Button>
							<Button variant="destructive">
								<Trash2 size={16} aria-hidden="true" />
								{language.t('design.components.buttons.destructive')}
							</Button>
						</div>
						<div class="design-demo-row">
							<Button variant="secondary" size="sm">
								{language.t('design.components.buttons.small')}
							</Button>
							<Button variant="default" disabled>
								{language.t('design.components.buttons.disabled')}
							</Button>
							<Button
								variant="ghost"
								size="icon"
								aria-label={language.t('design.components.buttons.icon')}
								title={language.t('design.components.buttons.icon')}
							>
								<Search size={20} aria-hidden="true" />
							</Button>
						</div>
						<pre class="design-code"><code
								>&lt;Button variant="default"&gt;{language.t(
									'design.components.buttons.primary'
								)}&lt;/Button&gt;
&lt;Button variant="secondary"&gt;{language.t('design.components.buttons.secondary')}&lt;/Button&gt;
&lt;Button variant="ghost"&gt;{language.t('design.components.buttons.ghost')}&lt;/Button&gt;</code
							></pre>
					</article>

					<article class="design-demo-card">
						<h3 class="design-demo-title">{language.t('design.components.forms')}</h3>
						<p class="design-demo-note">{language.t('design.components.forms.note')}</p>
						<div class="design-form">
							<label class="label" for="design-search">
								{language.t('design.components.forms.searchLabel')}
							</label>
							<div class="search-field">
								<Search size={16} aria-hidden="true" />
								<input
									id="design-search"
									class="input"
									type="search"
									placeholder={language.t('design.components.forms.searchPlaceholder')}
								/>
							</div>
							<label class="label" for="design-sort">
								{language.t('design.components.forms.selectLabel')}
							</label>
							<Select
								id="design-sort"
								label={language.t('design.components.forms.selectLabel')}
								options={sortOptions}
								bind:value={sortValue}
							/>
							<p class="design-helper">
								{language.t('design.components.forms.helper')}
							</p>
						</div>
					</article>

					<article class="design-demo-card">
						<h3 class="design-demo-title">{language.t('design.components.badges')}</h3>
						<p class="design-demo-note">{language.t('design.components.badges.note')}</p>
						<div class="design-demo-row">
							<span class="design-tag design-tag--success">
								<span class="design-tag-dot" aria-hidden="true"></span>
								{language.t('design.components.badge.owned')}
							</span>
							<span class="design-tag design-tag--warning">
								<span class="design-tag-dot" aria-hidden="true"></span>
								{language.t('design.components.badge.missing')}
							</span>
							<span class="design-tag design-tag--danger">
								<span class="design-tag-dot" aria-hidden="true"></span>
								{language.t('design.components.badge.warning')}
							</span>
						</div>
					</article>

					<article class="design-demo-card">
						<h3 class="design-demo-title">{language.t('design.components.panels')}</h3>
						<p class="design-demo-note">{language.t('design.components.panels.note')}</p>
						<div class="surface-card design-panel-demo">
							<div class="design-panel-head">
								<span class="design-panel-title">
									{language.t('design.components.panels.title')}
								</span>
								<span class="design-tag">Commander</span>
							</div>
							<p class="design-metric-label">
								{language.t('design.components.panels.metric')}
							</p>
							<p class="design-metric-value">€62.70</p>
							<div class="design-row-demo">
								<span class="design-thumb" aria-hidden="true"></span>
								<div class="design-row-copy">
									<span class="design-row-name">
										{language.t('design.components.panels.rowName')}
									</span>
									<span class="design-row-meta">
										{language.t('design.components.panels.rowMeta')}
									</span>
								</div>
								<span class="design-row-qty">{language.t('design.components.panels.rowQty')}</span>
							</div>
						</div>
					</article>

					<article class="design-demo-card design-demo-card--wide">
						<h3 class="design-demo-title">{language.t('design.components.reference.title')}</h3>
						<p class="design-demo-note">{language.t('design.components.reference.note')}</p>
						<div class="design-card-row">
							<img
								class="design-card-thumb"
								src={showcaseAsset(referenceTile.filename)}
								alt=""
								width={referenceTile.width}
								height={referenceTile.height}
								loading="lazy"
							/>
							<div class="design-card-row-copy">
								<span class="design-row-name">
									{language.t('design.components.panels.rowName')}
								</span>
								<span class="design-card-row-meta">
									{language.t('design.components.panels.rowMeta')}
								</span>
							</div>
							<span class="design-tag">
								<GameSlotMark shape="diamond" />
								{language.t('design.components.reference.rarity')}
							</span>
							<span class="design-card-price">€62.70</span>
						</div>
						<h4 class="design-subtitle">
							{language.t('design.components.reference.distribution')}
							<span class="design-palette-current">
								{language.t(PALETTE_NAME_KEYS[palette])}
							</span>
						</h4>
						<div
							class="design-distribution"
							role="img"
							aria-label={language.t('design.components.reference.distribution')}
						>
							{#each GAME_RAMP_TOKENS as token, index (token)}
								<span
									class="design-distribution-segment"
									style="width: {distributionShares[index]}%; background-color: var({token});"
								></span>
							{/each}
						</div>
						<div class="design-distribution-legend">
							{#each GAME_RAMP_TOKENS as token, index (token)}
								<span class="design-distribution-item" style="color: var({token});">
									<GameSlotMark shape={GAME_SLOT_SHAPES[index]} />
									<span>{language.t(PALETTE_SLOT_KEYS[palette][index])}</span>
									<span class="design-tabular">{distributionShares[index]}%</span>
								</span>
							{/each}
						</div>
					</article>

					<article class="design-demo-card">
						<h3 class="design-demo-title">
							{language.t('design.components.navigation')}
						</h3>
						<p class="design-demo-note">
							{language.t('design.components.navigation.note')}
						</p>
						<nav class="design-nav-demo" aria-label={language.t('design.components.navigation')}>
							<a href="#components" class="nav-link nav-link--active" aria-current="page">
								{language.t('design.components.nav.overview')}
							</a>
							<a href="#components" class="nav-link">
								{language.t('design.components.nav.cards')}
							</a>
							<a href="#components" class="nav-link">
								{language.t('design.components.nav.decks')}
							</a>
						</nav>
						<div
							class="design-tabs"
							role="tablist"
							aria-label={language.t('design.components.navigation')}
						>
							<button
								type="button"
								role="tab"
								aria-selected="true"
								class="design-tab design-tab--active"
							>
								{language.t('design.components.nav.overview')}
							</button>
							<button type="button" role="tab" aria-selected="false" class="design-tab">
								{language.t('design.components.nav.activity')}
							</button>
						</div>
					</article>

					<article class="design-demo-card design-demo-card--wide">
						<h3 class="design-demo-title">{language.t('design.components.feedback')}</h3>
						<p class="design-demo-note">{language.t('design.components.feedback.note')}</p>
						<div class="design-alerts">
							<p class="design-alert design-alert--info">
								<Info size={16} aria-hidden="true" />
								{language.t('design.components.feedback.info')}
							</p>
							<p class="design-alert design-alert--success">
								<CircleCheck size={16} aria-hidden="true" />
								{language.t('design.components.feedback.success')}
							</p>
							<p class="design-alert design-alert--warning">
								<TriangleAlert size={16} aria-hidden="true" />
								{language.t('design.components.feedback.warning')}
							</p>
							<p class="design-alert design-alert--danger">
								<CircleAlert size={16} aria-hidden="true" />
								{language.t('design.components.feedback.danger')}
							</p>
						</div>
					</article>
				</div>
			</section>

			<section id="guidelines" class="design-section" aria-labelledby="guidelines-title">
				<div class="design-section-head">
					<p class="design-section-index">07</p>
					<div>
						<h2 id="guidelines-title" class="design-section-title">
							{language.t('design.guidelines.title')}
						</h2>
						<p class="design-section-lead">{language.t('design.guidelines.lead')}</p>
					</div>
				</div>
				<div class="design-guidelines">
					<article class="design-rule-card design-rule-card--do">
						<h3>
							<CircleCheck size={18} aria-hidden="true" />
							{language.t('design.guidelines.do.title')}
						</h3>
						<ul>
							<li><Check size={15} aria-hidden="true" />{language.t('design.guidelines.do.1')}</li>
							<li><Check size={15} aria-hidden="true" />{language.t('design.guidelines.do.2')}</li>
							<li><Check size={15} aria-hidden="true" />{language.t('design.guidelines.do.3')}</li>
							<li><Check size={15} aria-hidden="true" />{language.t('design.guidelines.do.4')}</li>
						</ul>
					</article>
					<article class="design-rule-card design-rule-card--dont">
						<h3>
							<X size={18} aria-hidden="true" />
							{language.t('design.guidelines.dont.title')}
						</h3>
						<ul>
							<li><X size={15} aria-hidden="true" />{language.t('design.guidelines.dont.1')}</li>
							<li><X size={15} aria-hidden="true" />{language.t('design.guidelines.dont.2')}</li>
							<li><X size={15} aria-hidden="true" />{language.t('design.guidelines.dont.3')}</li>
							<li><X size={15} aria-hidden="true" />{language.t('design.guidelines.dont.4')}</li>
							<li><X size={15} aria-hidden="true" />{language.t('design.guidelines.dont.5')}</li>
						</ul>
					</article>
				</div>
				<article class="design-callout">
					<h3>{language.t('design.guidelines.a11y.title')}</h3>
					<p>{language.t('design.guidelines.a11y.body')}</p>
				</article>
				<article class="design-demo-card">
					<h3 class="design-demo-title">{language.t('design.agents.rulesTitle')}</h3>
					<ol class="design-agent-rules">
						<li>{language.t('design.agents.rule.1')}</li>
						<li>{language.t('design.agents.rule.2')}</li>
						<li>{language.t('design.agents.rule.3')}</li>
						<li>{language.t('design.agents.rule.4')}</li>
						<li>{language.t('design.agents.rule.5')}</li>
					</ol>
					<p class="design-footnote">
						{language.t('design.agents.canonical')}: <code>docs/DESIGN_SYSTEM.md</code>
					</p>
					<p class="design-footnote">{language.t('design.agents.exposureNote')}</p>
					<p class="design-footnote">{language.t('design.footer.note')}</p>
				</article>
			</section>
		</div>
	</div>
</div>

<style>
	.design-page {
		position: relative;
		isolation: isolate;
		max-width: 88rem;
		display: flex;
		flex-direction: column;
		gap: 2rem;
	}
	.design-ambient {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
	}

	.design-hero {
		position: relative;
		overflow: hidden;
		display: grid;
		grid-template-columns: minmax(0, 1.5fr) minmax(16rem, 0.8fr);
		gap: 2rem;
		align-items: end;
		padding: clamp(1.5rem, 4vw, 3rem);
		background: var(--surface-glass-strong);
		border: 1px solid var(--surface-glass-border);
		border-radius: var(--radius-panel);
		backdrop-filter: blur(var(--backdrop-blur));
		box-shadow: var(--surface-glass-highlight);
	}
	.design-hero-grid {
		position: absolute;
		inset: 0;
		background-image:
			linear-gradient(
				to right,
				color-mix(in srgb, var(--color-border) 55%, transparent) 1px,
				transparent 1px
			),
			linear-gradient(
				to bottom,
				color-mix(in srgb, var(--color-border) 55%, transparent) 1px,
				transparent 1px
			);
		background-size: 32px 32px;
		mask-image: linear-gradient(to bottom right, black, transparent 72%);
		pointer-events: none;
	}
	.design-hero-copy,
	.design-hero-card {
		position: relative;
	}
	.design-eyebrow {
		margin: 0 0 0.75rem;
		font-family: var(--font-mono);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		letter-spacing: 0.09em;
		text-transform: uppercase;
		color: var(--color-primary);
	}
	.design-title {
		margin: 0;
		font-family: var(--font-display);
		font-size: clamp(2.25rem, 5vw, 3.75rem);
		line-height: 1.02;
		font-weight: 400;
		letter-spacing: -0.025em;
		color: var(--color-foreground);
	}
	.design-lead {
		max-width: 46rem;
		margin: 1rem 0 0;
		font-size: var(--text-body);
		line-height: var(--text-body--line-height);
		color: var(--color-text-secondary);
	}
	.design-hero-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem 0.75rem;
		margin: 1rem 0 0;
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		line-height: 1.4;
		color: var(--color-text-muted);
	}
	.design-hero-card {
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
		padding: 1.125rem;
		border: 1px solid var(--surface-glass-border);
		border-radius: var(--radius-card);
		background: var(--surface-glass-strong);
		backdrop-filter: blur(var(--backdrop-blur));
	}
	.design-hero-card-row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		min-width: 0;
		font-size: 0.8125rem;
	}
	.design-hero-card-row code {
		margin-left: auto;
		font-family: var(--font-mono);
		font-size: 0.75rem;
		color: var(--color-foreground);
		text-align: right;
		overflow-wrap: anywhere;
	}
	.design-mono-label {
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-text-muted);
	}
	.design-hero-card-rule {
		height: 1px;
		background: var(--color-border);
		margin: 0.2rem 0;
	}
	.design-signal-dot {
		width: 10px;
		height: 10px;
		border-radius: 999px;
		background: var(--color-primary);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 22%, transparent);
	}

	.design-layout {
		display: grid;
		grid-template-columns: 11.5rem minmax(0, 1fr);
		gap: clamp(1.5rem, 4vw, 3.5rem);
		align-items: start;
	}
	.design-toc {
		position: sticky;
		top: calc(var(--app-header-height) + 1.5rem);
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		padding: 1rem 0;
	}
	.design-toc-title {
		margin: 0 0 0.5rem;
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--color-text-muted);
	}
	.design-toc a {
		padding: 0.45rem 0.65rem;
		border-left: 2px solid transparent;
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		text-decoration: none;
	}
	.design-toc a:hover,
	.design-toc a:focus-visible {
		border-left-color: var(--color-primary);
		color: var(--color-foreground);
	}
	.design-content {
		display: flex;
		flex-direction: column;
		gap: 3.5rem;
		min-width: 0;
	}
	.design-section {
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
		scroll-margin-top: calc(var(--app-header-height) + 1.5rem);
	}
	.design-section-head {
		display: flex;
		gap: 1rem;
		align-items: baseline;
	}
	.design-section-index {
		margin: 0;
		flex: none;
		font-family: var(--font-mono);
		font-size: 0.75rem;
		color: var(--color-primary);
	}
	.design-section-title {
		margin: 0;
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-page-title);
		line-height: var(--text-page-title--line-height);
		font-weight: 400;
		letter-spacing: -0.02em;
		color: var(--color-foreground);
	}
	.design-section-lead {
		max-width: 58rem;
		margin: 0.4rem 0 0;
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		color: var(--color-text-secondary);
	}
	.design-subtitle {
		margin: 0 0 0.65rem;
		font-size: var(--text-body-compact);
		font-weight: 600;
		color: var(--color-foreground);
	}

	.design-principles {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.75rem;
	}
	.design-principle {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		padding: 1rem;
		background: var(--surface-glass);
		border: 1px solid var(--surface-glass-border);
		border-radius: var(--radius-card);
		backdrop-filter: blur(var(--backdrop-blur));
		box-shadow: var(--surface-glass-highlight);
	}
	.design-principle--signal {
		border-color: color-mix(in srgb, var(--color-primary) 38%, var(--color-border));
		background: linear-gradient(
			160deg,
			color-mix(in srgb, var(--color-primary) 10%, var(--surface-glass)),
			var(--surface-glass) 65%
		);
	}
	.design-principle-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.design-principle-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.9rem;
		height: 1.9rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-control);
		background: var(--color-surface);
		color: var(--color-text-secondary);
	}
	.design-principle--signal .design-principle-icon {
		border-color: color-mix(in srgb, var(--color-primary) 40%, var(--color-border));
		color: var(--color-primary);
	}
	.design-principle-number {
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		color: var(--color-text-muted);
	}
	.design-principle h3 {
		margin: 0;
		font-family: var(--font-body);
		font-weight: 600;
		font-size: 1.125rem;
		font-weight: 400;
		color: var(--color-foreground);
	}
	.design-principle p {
		margin: 0;
		font-size: 0.8125rem;
		line-height: 1.45;
		color: var(--color-text-secondary);
	}

	.design-color-groups {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 1.25rem 1.75rem;
	}
	.design-color-group {
		min-width: 0;
	}
	.design-swatches {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.design-swatch {
		display: grid;
		grid-template-columns: 2.25rem minmax(0, 1fr) 1.75rem;
		align-items: center;
		gap: 0.6rem;
		padding: 0.45rem;
		background: var(--color-card);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-control);
	}
	.design-swatch-chip {
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 0.375rem;
		border: 1px solid var(--color-border-strong);
	}
	.design-swatch-meta {
		display: flex;
		flex-direction: column;
		min-width: 0;
		gap: 0.1rem;
	}
	.design-swatch-name {
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		color: var(--color-foreground);
		overflow-wrap: anywhere;
	}
	.design-swatch-value {
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		color: var(--color-text-muted);
	}
	.design-copy {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.75rem;
		height: 1.75rem;
		padding: 0;
		border: 1px solid transparent;
		border-radius: 0.375rem;
		background: transparent;
		color: var(--color-text-muted);
		cursor: pointer;
	}
	.design-copy:hover,
	.design-copy:focus-visible {
		border-color: var(--color-border-strong);
		color: var(--color-foreground);
	}

	.design-type-specimens {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.75rem;
	}
	.design-specimen {
		display: flex;
		flex-direction: column;
		gap: 0.65rem;
		padding: 1.125rem;
		background: var(--color-card);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
	}
	.design-specimen-head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0.35rem;
		font-family: var(--font-mono);
		font-size: 0.625rem;
		color: var(--color-text-muted);
	}
	.design-specimen-label {
		color: var(--color-primary);
	}
	.design-sample-display {
		margin: 0;
		font-family: var(--font-display);
		font-size: 2.5rem;
		line-height: 1.05;
		color: var(--color-foreground);
	}
	.design-sample-interface {
		margin: 0;
		font-family: var(--font-body);
		font-size: 1.0625rem;
		line-height: 1.5;
		color: var(--color-foreground);
	}
	.design-sample-mono {
		margin: 0;
		font-family: var(--font-mono);
		font-size: 0.8125rem;
		line-height: 1.65;
		color: var(--color-foreground);
	}
	.design-specimen-note {
		margin: auto 0 0;
		font-size: 0.75rem;
		line-height: 1.4;
		color: var(--color-text-muted);
	}
	.design-table-wrap {
		overflow-x: auto;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--color-card);
	}
	.design-table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.8125rem;
	}
	.design-table th,
	.design-table td {
		padding: 0.6rem 0.85rem;
		text-align: left;
		border-bottom: 1px solid var(--color-border);
	}
	.design-table th {
		font-family: var(--font-mono);
		font-size: 0.625rem;
		letter-spacing: 0.07em;
		text-transform: uppercase;
		color: var(--color-text-muted);
		background: var(--color-surface);
	}
	.design-table tr:last-child td {
		border-bottom: 0;
	}
	.design-table code {
		font-family: var(--font-mono);
		font-size: 0.75rem;
		color: var(--color-primary);
	}
	.design-tabular {
		font-family: var(--font-mono);
		font-size: 0.75rem;
		color: var(--color-text-secondary);
		white-space: nowrap;
	}

	.design-layout-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 0.75rem;
	}
	.design-demo-card {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		min-width: 0;
		padding: 1.125rem;
		background: var(--surface-glass);
		border: 1px solid var(--surface-glass-border);
		border-radius: var(--radius-card);
		backdrop-filter: blur(var(--backdrop-blur));
		box-shadow: var(--surface-glass-highlight);
	}
	.design-demo-card--wide {
		grid-column: 1 / -1;
	}
	.design-demo-title {
		margin: 0;
		font-family: var(--font-body);
		font-weight: 600;
		font-size: 1.125rem;
		font-weight: 400;
		color: var(--color-foreground);
	}
	.design-demo-note {
		margin: 0;
		font-size: 0.75rem;
		line-height: 1.45;
		color: var(--color-text-muted);
	}
	.design-spacing-list {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
	}
	.design-spacing-row {
		display: grid;
		grid-template-columns: 4rem minmax(0, 1fr) auto;
		gap: 0.5rem;
		align-items: center;
		font-family: var(--font-mono);
		font-size: 0.625rem;
		color: var(--color-text-muted);
	}
	.design-spacing-row code {
		overflow-wrap: anywhere;
	}
	.design-spacing-bar {
		height: 0.375rem;
		border-radius: 2px;
		background: var(--color-primary);
		opacity: 0.7;
	}
	.design-spacing-value {
		color: var(--color-foreground);
	}
	.design-radius-row {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.6rem;
	}
	.design-radius-item {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		font-size: 0.6875rem;
		color: var(--color-text-secondary);
	}
	.design-radius-item code {
		font-family: var(--font-mono);
		font-size: 0.625rem;
		color: var(--color-text-muted);
	}
	.design-radius-box {
		width: 2.5rem;
		height: 2.25rem;
		margin-bottom: 0.15rem;
		border: 1px solid var(--color-primary);
		background: color-mix(in srgb, var(--color-primary) 12%, transparent);
	}
	.design-radius-box--control {
		border-radius: var(--radius-control);
	}
	.design-radius-box--card {
		border-radius: var(--radius-card);
	}
	.design-radius-box--panel {
		border-radius: var(--radius-panel);
	}
	.design-radius-box--pill {
		border-radius: 999px;
	}
	.design-rule {
		height: 1px;
		margin: 0.15rem 0;
		background: var(--color-border);
	}
	.design-targets {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.6rem;
	}
	.design-target {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 2.75rem;
		height: 2.75rem;
		border: 1px dashed var(--color-primary);
		border-radius: 0.5rem;
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		color: var(--color-primary);
	}
	.design-target--compact {
		width: 2.5rem;
		height: 2.5rem;
	}
	.design-targets p {
		flex: 1 1 10rem;
		margin: 0;
		font-size: 0.75rem;
		line-height: 1.45;
		color: var(--color-text-muted);
	}
	.design-container-demo {
		display: grid;
		grid-template-columns: 1fr 1.6fr 1fr;
		gap: 0.35rem;
		align-items: center;
		padding: 0.5rem;
		border: 1px dashed var(--color-border-strong);
		border-radius: var(--radius-control);
	}
	.design-container-demo span {
		height: 1.5rem;
		border-radius: 0.25rem;
		background: color-mix(in srgb, var(--color-primary) 16%, transparent);
	}
	.design-container-demo span:nth-child(2) {
		background: var(--color-primary);
	}
	.design-breakpoints {
		display: flex;
		flex-direction: column;
		gap: 0.45rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.75rem;
		color: var(--color-text-secondary);
	}
	.design-breakpoints li {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.design-breakpoints code {
		flex: none;
		min-width: 3.5rem;
		padding: 0.15rem 0.35rem;
		border: 1px solid var(--color-border);
		border-radius: 0.25rem;
		font-family: var(--font-mono);
		font-size: 0.625rem;
		color: var(--color-primary);
		text-align: center;
	}

	.design-components {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	.design-demo-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.design-code {
		margin: 0;
		padding: 0.75rem 0.85rem;
		overflow-x: auto;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-control);
		background: var(--color-surface);
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		line-height: 1.65;
		color: var(--color-text-secondary);
	}
	.design-form {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
	}
	.design-form .label {
		margin: 0.35rem 0 0;
		font-size: 0.75rem;
	}
	.design-form .label:first-child {
		margin-top: 0;
	}
	.design-helper {
		margin: 0.2rem 0 0;
		font-size: 0.6875rem;
		line-height: 1.4;
		color: var(--color-text-muted);
	}
	.design-tag {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 22px;
		padding: 0 0.45rem;
		border: 1px solid var(--color-border);
		border-radius: 0.3rem;
		background: var(--color-surface);
		font-size: 0.6875rem;
		font-weight: 500;
		line-height: 1;
		color: var(--color-text-secondary);
		white-space: nowrap;
	}
	.design-tag-dot {
		width: 0.4rem;
		height: 0.4rem;
		border-radius: 999px;
		background: currentColor;
	}
	.design-tag--success {
		border-color: color-mix(in srgb, var(--color-success) 32%, var(--color-border));
		color: var(--color-success);
	}
	.design-tag--warning {
		border-color: color-mix(in srgb, var(--color-warning) 32%, var(--color-border));
		color: var(--color-warning);
	}
	.design-tag--danger {
		border-color: color-mix(in srgb, var(--color-destructive) 32%, var(--color-border));
		color: var(--color-destructive);
	}
	.design-panel-demo {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		padding: 0.9rem;
		background: var(--color-surface);
		border-color: var(--color-border);
	}
	.design-panel-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		margin-bottom: 0.35rem;
	}
	.design-panel-title {
		font-family: var(--font-body);
		font-weight: 600;
		font-size: 1rem;
		color: var(--color-foreground);
	}
	.design-metric-label {
		margin: 0;
		font-family: var(--font-mono);
		font-size: 0.625rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-text-muted);
	}
	.design-metric-value {
		margin: 0;
		font-family: var(--font-body);
		font-weight: 600;
		font-size: 1.75rem;
		line-height: 1.1;
		color: var(--color-foreground);
	}
	.design-row-demo {
		display: flex;
		align-items: center;
		gap: 0.65rem;
		margin-top: 0.4rem;
		padding: 0.55rem 0.65rem;
		background: var(--color-card);
		border: 1px solid var(--color-border);
		border-radius: var(--radius-control);
	}
	.design-thumb {
		flex: none;
		width: 1.65rem;
		height: 2.3rem;
		border-radius: 0.2rem;
		background: linear-gradient(145deg, #62778f, #26313d 55%, #5b6b8c);
	}
	.design-row-copy {
		display: flex;
		flex-direction: column;
		min-width: 0;
		gap: 0.1rem;
	}
	.design-row-name {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.8125rem;
		font-weight: 600;
		color: var(--color-foreground);
	}
	.design-row-meta {
		font-family: var(--font-mono);
		font-size: 0.625rem;
		color: var(--color-text-muted);
	}
	.design-row-qty {
		margin-left: auto;
		font-family: var(--font-mono);
		font-size: 0.75rem;
		color: var(--color-foreground);
	}
	.design-nav-demo {
		display: flex;
		flex-wrap: wrap;
		gap: 0.15rem;
		padding: 0.25rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-control);
		background: var(--color-surface);
	}
	.design-tabs {
		display: flex;
		gap: 1.25rem;
		border-bottom: 1px solid var(--color-border);
	}
	.design-tab {
		position: relative;
		padding: 0.45rem 0;
		border: 0;
		background: transparent;
		font-family: var(--font-body);
		font-size: 0.8125rem;
		font-weight: 500;
		color: var(--color-text-muted);
		cursor: pointer;
	}
	.design-tab--active {
		color: var(--color-foreground);
	}
	.design-tab--active::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: -1px;
		height: 2px;
		background: var(--color-primary);
	}
	.design-alerts {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.design-alert {
		display: flex;
		align-items: flex-start;
		gap: 0.55rem;
		margin: 0;
		padding: 0.7rem 0.8rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-control);
		background: var(--color-surface);
		font-size: 0.75rem;
		line-height: 1.45;
		color: var(--color-text-secondary);
	}
	.design-alert :global(svg) {
		flex: none;
		margin-top: 0.1rem;
	}
	.design-alert--info {
		border-color: color-mix(in srgb, var(--color-info) 36%, var(--color-border));
		background: color-mix(in srgb, var(--color-info) 8%, var(--color-card));
	}
	.design-alert--info :global(svg) {
		color: var(--color-info);
	}
	.design-alert--success {
		border-color: color-mix(in srgb, var(--color-success) 36%, var(--color-border));
		background: color-mix(in srgb, var(--color-success) 8%, var(--color-card));
	}
	.design-alert--success :global(svg) {
		color: var(--color-success);
	}
	.design-alert--warning {
		border-color: color-mix(in srgb, var(--color-warning) 36%, var(--color-border));
		background: color-mix(in srgb, var(--color-warning) 8%, var(--color-card));
	}
	.design-alert--warning :global(svg) {
		color: var(--color-warning);
	}
	.design-alert--danger {
		border-color: color-mix(in srgb, var(--color-destructive) 36%, var(--color-border));
		background: color-mix(in srgb, var(--color-destructive) 8%, var(--color-card));
	}
	.design-alert--danger :global(svg) {
		color: var(--color-destructive);
	}

	.design-guidelines {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	.design-rule-card {
		padding: 1.125rem;
		background: var(--surface-glass);
		border: 1px solid var(--surface-glass-border);
		border-radius: var(--radius-card);
		backdrop-filter: blur(var(--backdrop-blur));
		box-shadow: var(--surface-glass-highlight);
	}
	.design-rule-card--do {
		border-top: 2px solid var(--color-success);
	}
	.design-rule-card--dont {
		border-top: 2px solid var(--color-destructive);
	}
	.design-rule-card h3 {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 0 0 0.75rem;
		font-family: var(--font-body);
		font-weight: 600;
		font-size: 1.125rem;
		font-weight: 400;
		color: var(--color-foreground);
	}
	.design-rule-card--do h3 :global(svg) {
		color: var(--color-success);
	}
	.design-rule-card--dont h3 :global(svg) {
		color: var(--color-destructive);
	}
	.design-rule-card ul {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.8125rem;
		line-height: 1.45;
		color: var(--color-text-secondary);
	}
	.design-rule-card li {
		display: flex;
		align-items: flex-start;
		gap: 0.55rem;
	}
	.design-rule-card li :global(svg) {
		flex: none;
		margin-top: 0.15rem;
	}
	.design-rule-card--do li :global(svg) {
		color: var(--color-success);
	}
	.design-rule-card--dont li :global(svg) {
		color: var(--color-destructive);
	}
	.design-callout {
		padding: 1rem 1.125rem;
		border: 1px solid var(--surface-glass-border);
		border-left: 2px solid var(--color-primary);
		border-radius: var(--radius-card);
		background: var(--surface-glass);
		backdrop-filter: blur(var(--backdrop-blur));
	}
	.design-callout h3 {
		margin: 0 0 0.35rem;
		font-family: var(--font-body);
		font-weight: 600;
		font-size: 1.125rem;
		font-weight: 400;
		color: var(--color-foreground);
	}
	.design-callout p {
		margin: 0;
		font-size: 0.8125rem;
		line-height: 1.55;
		color: var(--color-text-secondary);
	}

	.design-agent-rules {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		margin: 0;
		padding-left: 1.25rem;
		font-size: 0.8125rem;
		line-height: 1.45;
		color: var(--color-text-secondary);
	}
	.design-agent-rules li::marker {
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		color: var(--color-primary);
	}
	.design-footnote {
		margin: 0;
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		line-height: 1.5;
		color: var(--color-text-muted);
	}

	.design-card-row {
		display: flex;
		align-items: center;
		gap: 0.85rem;
		min-width: 0;
	}
	.design-card-thumb {
		flex: none;
		width: 4.5rem;
		aspect-ratio: 63 / 88;
		height: auto;
		object-fit: cover;
		border-radius: 0.5rem;
		border: 1px solid var(--color-border);
	}
	.design-card-row-copy {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		min-width: 0;
	}
	.design-card-row-meta {
		font-family: var(--font-mono);
		font-size: 0.75rem;
		color: var(--color-text-muted);
	}
	.design-card-price {
		margin-left: auto;
		font-family: var(--font-mono);
		font-size: 1rem;
		font-variant-numeric: tabular-nums;
		color: var(--color-foreground);
		white-space: nowrap;
	}
	.design-distribution {
		display: flex;
		height: 1.5rem;
		overflow: hidden;
		border-radius: var(--radius-control);
		border: 1px solid var(--color-border);
	}
	.design-distribution-segment {
		display: block;
		height: 100%;
	}
	.design-distribution-legend {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 0.5rem;
	}
	.design-distribution-item {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-width: 0;
		font-size: 0.75rem;
		color: var(--color-text-secondary);
	}
	.design-distribution-item span:nth-child(2) {
		overflow-wrap: anywhere;
	}
	@media (max-width: 700px) {
		.design-distribution-legend {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	.design-palette-switch {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		margin-top: 1.25rem;
	}
	.design-palette-options {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.design-palette-option {
		display: inline-flex;
		align-items: center;
		gap: 0.45rem;
		min-height: var(--target-compact);
		padding: 0.35rem 0.7rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-control);
		background: var(--color-surface);
		color: var(--color-text-secondary);
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
		font-weight: 500;
		cursor: pointer;
	}
	.design-palette-option:hover,
	.design-palette-option:focus-visible {
		border-color: var(--color-border-strong);
		color: var(--color-foreground);
	}
	.design-palette-option[aria-pressed='true'] {
		border-color: var(--color-primary);
		background: color-mix(in srgb, var(--color-primary) 12%, var(--color-surface));
		color: var(--color-foreground);
	}
	.design-palette-dot {
		width: 0.6rem;
		height: 0.6rem;
		border-radius: 999px;
		background: var(--color-primary);
	}

	.design-palette-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	.design-palette-card {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 1.125rem;
		background: var(--surface-glass);
		border: 1px solid var(--surface-glass-border);
		border-radius: var(--radius-card);
		backdrop-filter: blur(var(--backdrop-blur));
		box-shadow: var(--surface-glass-highlight);
	}
	.design-palette-card[data-active='true'] {
		border-color: var(--color-primary);
		box-shadow: 0 0 0 1px var(--color-primary);
	}
	.design-palette-card-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}
	.design-palette-card-head .design-subtitle {
		margin: 0;
		font-size: var(--text-body);
	}
	.design-palette-apply {
		min-height: var(--target-compact);
		padding: 0.3rem 0.7rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-control);
		background: transparent;
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-weight: 600;
		cursor: pointer;
	}
	.design-palette-apply:hover {
		border-color: var(--color-border-strong);
		color: var(--color-foreground);
	}
	.design-palette-apply[aria-pressed='true'] {
		border-color: var(--color-primary);
		color: var(--color-primary);
	}
	.design-palette-note {
		margin: 0;
		font-size: 0.8125rem;
		line-height: 1.45;
		color: var(--color-text-secondary);
	}
	.design-palette-preview {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.design-focus-sample {
		box-shadow:
			0 0 0 2px var(--color-background),
			0 0 0 4px var(--color-ring);
	}
	.design-ramp {
		display: grid;
		grid-template-columns: repeat(5, minmax(0, 1fr));
		gap: 0.4rem;
	}
	.design-ramp-slot {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		min-width: 0;
	}
	.design-ramp-chip {
		height: 2rem;
		border-radius: 0.375rem;
		border: 1px solid var(--color-border-strong);
	}
	.design-ramp-label {
		font-size: 0.6875rem;
		line-height: 1.3;
		color: var(--color-text-secondary);
		overflow-wrap: anywhere;
	}
	.design-palette-current {
		margin-left: 0.5rem;
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		font-weight: 400;
		color: var(--color-primary);
	}
	.design-contrast-list {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		margin: 0.5rem 0 0;
		padding: 0;
		list-style: none;
	}
	.design-contrast-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.45rem 0.55rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-control);
		background: var(--color-surface);
		font-size: 0.8125rem;
	}
	.design-contrast-pair {
		display: inline-flex;
		align-items: center;
		gap: 0.55rem;
		min-width: 0;
	}
	.design-contrast-sample {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex: none;
		width: 2rem;
		height: 1.75rem;
		border: 1px solid var(--color-border-strong);
		border-radius: 0.3rem;
		font-size: 0.75rem;
		font-weight: 600;
	}
	.design-contrast-values {
		display: inline-flex;
		align-items: center;
		gap: 0.55rem;
		font-family: var(--font-mono);
		font-size: 0.6875rem;
		color: var(--color-text-muted);
	}
	.design-contrast-status[data-passes='true'] {
		color: var(--color-success);
	}
	.design-contrast-status[data-passes='false'] {
		color: var(--color-destructive);
	}

	@media (max-width: 1100px) {
		.design-principles {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.design-layout-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.design-layout-grid > :last-child {
			grid-column: 1 / -1;
		}
	}
	@media (max-width: 900px) {
		.design-hero {
			grid-template-columns: minmax(0, 1fr);
			align-items: start;
		}
		.design-layout {
			grid-template-columns: minmax(0, 1fr);
		}
		.design-toc {
			position: static;
			flex-direction: row;
			flex-wrap: wrap;
			gap: 0.25rem 0.5rem;
			padding: 0;
		}
		.design-toc-title {
			flex-basis: 100%;
			margin-bottom: 0.15rem;
		}
		.design-toc a {
			padding: 0.35rem 0.6rem;
			border: 1px solid var(--color-border);
			border-radius: var(--radius-control);
			font-size: 0.75rem;
		}
		.design-color-groups,
		.design-palette-grid,
		.design-type-specimens,
		.design-components,
		.design-guidelines {
			grid-template-columns: minmax(0, 1fr);
		}
		.design-principles,
		.design-layout-grid {
			grid-template-columns: minmax(0, 1fr);
		}
		.design-layout-grid > :last-child {
			grid-column: auto;
		}
		.design-alerts {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 600px) {
		.design-swatches {
			grid-template-columns: minmax(0, 1fr);
		}
		.design-section-head {
			gap: 0.6rem;
		}
	}
</style>
