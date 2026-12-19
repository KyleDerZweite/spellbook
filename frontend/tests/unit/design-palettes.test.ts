import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio, deltaE, parseColor } from '../../src/lib/theme/contrast.ts';
import { GAME_RAMP_TOKENS, GAME_SLOT_SHAPES, PALETTE_GAMES } from '../../src/lib/theme/palette.ts';

const appCss = readFileSync(new URL('../../src/app.css', import.meta.url), 'utf8');
const paletteCss = readFileSync(
	new URL('../../src/lib/theme/palettes.css', import.meta.url),
	'utf8'
);
const surfacesCss = readFileSync(
	new URL('../../src/lib/theme/surfaces.css', import.meta.url),
	'utf8'
);

function tokenValue(css: string, token: string): string {
	const match = css.match(new RegExp(`${token}:\\s*([^;]+);`));
	if (!match) throw new Error(`Missing token ${token}`);
	return match[1].trim();
}

function themeBlock(css: string, selector: RegExp): string {
	const match = css.match(selector);
	if (!match) throw new Error('Missing theme block');
	return match[1];
}

const base = {
	dark: {
		background: tokenValue(themeBlock(appCss, /@theme\s*\{([\s\S]*?)\n\}/), '--color-background'),
		card: tokenValue(themeBlock(appCss, /@theme\s*\{([\s\S]*?)\n\}/), '--color-card')
	},
	light: {
		background: tokenValue(
			themeBlock(appCss, /html\.light\s*\{([\s\S]*?)\n\}/),
			'--color-background'
		),
		card: tokenValue(themeBlock(appCss, /html\.light\s*\{([\s\S]*?)\n\}/), '--color-card')
	}
};

function paletteTokens(mode: 'dark' | 'light', game: string): Record<string, string> {
	const blocks = [...paletteCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
	const block = blocks.find(([, selector]) => {
		const light = selector.trim().startsWith('.light');
		return (mode === 'light') === light && selector.includes(`data-palette='${game}'`);
	});
	if (!block) throw new Error(`Missing ${mode} palette for ${game}`);
	return Object.fromEntries(
		[...block[2].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [
			name,
			value.trim()
		])
	);
}

function rgbDistance(first: string, second: string): number {
	const a = parseColor(first);
	const b = parseColor(second);
	if (!a || !b) throw new Error(`Unparseable color: ${first} / ${second}`);
	return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/** Alpha (0-1) of `--surface-glass` for one theme, straight from surfaces.css. */
function glassAlpha(mode: 'dark' | 'light'): number {
	const segment =
		mode === 'light' ? surfacesCss.slice(surfacesCss.indexOf('\nhtml.light {')) : surfacesCss;
	const match = segment.match(/--surface-glass:\s*color-mix\(in srgb, var\(--color-card\) (\d+)%/);
	if (!match) throw new Error(`Missing glass alpha for ${mode}`);
	return Number(match[1]) / 100;
}

function ratio(foreground: string, background: string): number {
	const first = parseColor(foreground);
	const second = parseColor(background);
	if (!first || !second) throw new Error(`Unparseable color: ${foreground} / ${background}`);
	return contrastRatio(first, second);
}

describe('game palettes', () => {
	it('keeps every palette defined only in palettes.css, never in app.css', () => {
		expect(appCss).not.toMatch(/--color-(primary|accent|ring|game-\d):\s*#[0-9a-f]{6}/i);
	});

	it('gives every ramp slot one unique shape', () => {
		expect(GAME_SLOT_SHAPES).toHaveLength(GAME_RAMP_TOKENS.length);
		expect(new Set(GAME_SLOT_SHAPES).size).toBe(GAME_SLOT_SHAPES.length);
	});

	it('keeps the signal accent distinct from every ramp slot', () => {
		for (const game of PALETTE_GAMES) {
			for (const mode of ['dark', 'light'] as const) {
				const tokens = paletteTokens(mode, game);
				const primary = parseColor(tokens['--color-primary']);
				if (!primary) throw new Error(`Unparseable primary ${tokens['--color-primary']}`);
				for (const token of GAME_RAMP_TOKENS) {
					const slot = parseColor(tokens[token]);
					if (!slot) throw new Error(`Unparseable ramp color ${tokens[token]}`);
					expect(
						rgbDistance(tokens['--color-primary'], tokens[token]),
						`${mode} ${game} primary vs ${token}`
					).toBeGreaterThanOrEqual(45);
					expect(
						deltaE(primary, slot),
						`${mode} ${game} primary ΔE vs ${token}`
					).toBeGreaterThanOrEqual(20);
				}
			}
		}
	});

	it('keeps MTG red and green clear of status colors', () => {
		const status = {
			dark: ['#ff7b8a', '#5ed39a'],
			light: ['#c22a41', '#17784a']
		} as const;
		for (const mode of ['dark', 'light'] as const) {
			const tokens = paletteTokens(mode, 'mtg');
			for (const statusColor of status[mode]) {
				for (const token of ['--color-game-4', '--color-game-5']) {
					expect(
						rgbDistance(tokens[token], statusColor),
						`${mode} mtg ${token} vs ${statusColor}`
					).toBeGreaterThanOrEqual(40);
					const slot = parseColor(tokens[token]);
					const status = parseColor(statusColor);
					if (!slot || !status) throw new Error('Unparseable MTG status color');
					expect(
						deltaE(slot, status),
						`${mode} mtg ${token} ΔE vs ${statusColor}`
					).toBeGreaterThanOrEqual(18);
				}
			}
		}
	});

	it('keeps the Digimon variable slot clear of the Pokémon accent', () => {
		for (const mode of ['dark', 'light'] as const) {
			expect(
				rgbDistance(
					paletteTokens(mode, 'digimon')['--color-game-5'],
					paletteTokens(mode, 'pokemon')['--color-primary']
				),
				`${mode} digimon game-5 vs pokemon primary`
			).toBeGreaterThanOrEqual(45);
		}
	});

	it('defines every palette for both themes', () => {
		for (const game of PALETTE_GAMES) {
			for (const mode of ['dark', 'light'] as const) {
				const tokens = paletteTokens(mode, game);
				for (const token of [
					'--color-primary',
					'--color-primary-hover',
					'--color-primary-foreground',
					'--color-accent',
					'--color-ring',
					...GAME_RAMP_TOKENS
				]) {
					expect(tokens[token], `${mode} ${game} ${token}`).toMatch(/^#[0-9a-f]{6}$/i);
				}
			}
		}
	});

	it('keeps ramp marks readable on glass over the worst-case backdrop', () => {
		// Content sits in the scrimmed center, never over raw corner artwork.
		// Worst cases: glass over the page background, and glass over the
		// center-scrim-weighted extreme pixel (white artwork in dark mode,
		// black artwork in light mode; center scrim alpha from surfaces.css
		// linear gradient: 0.74 dark, 0.80 light).
		for (const game of PALETTE_GAMES) {
			for (const mode of ['dark', 'light'] as const) {
				const tokens = paletteTokens(mode, game);
				const alpha = glassAlpha(mode);
				const background = parseColor(base[mode].background);
				const card = parseColor(base[mode].card);
				if (!background || !card) throw new Error('Unparseable base color');
				const extreme = mode === 'dark' ? [255, 255, 255] : [0, 0, 0];
				const centerScrim = mode === 'dark' ? 0.74 : 0.8;
				const weightedBackdrop = background.map(
					(channel, index) => channel * centerScrim + extreme[index] * (1 - centerScrim)
				) as unknown as [number, number, number];
				const backdrops = [background, weightedBackdrop];
				for (const backdrop of backdrops) {
					const glass = card.map(
						(channel, index) => channel * alpha + backdrop[index] * (1 - alpha)
					) as unknown as [number, number, number];
					for (const token of GAME_RAMP_TOKENS) {
						const slot = parseColor(tokens[token]);
						if (!slot) throw new Error(`Unparseable ramp color ${tokens[token]}`);
						expect(
							contrastRatio(slot, glass),
							`${mode} ${game} ${token} on glass over backdrop`
						).toBeGreaterThanOrEqual(3);
					}
				}
			}
		}
	});

	it('keeps labels, rings and ramp marks above contrast minimums', () => {
		for (const game of PALETTE_GAMES) {
			for (const mode of ['dark', 'light'] as const) {
				const tokens = paletteTokens(mode, game);
				const label = `${mode} ${game}`;
				expect(
					ratio(tokens['--color-primary-foreground'], tokens['--color-primary']),
					`${label} label on primary`
				).toBeGreaterThanOrEqual(4.5);
				expect(
					ratio(tokens['--color-primary'], base[mode].background),
					`${label} primary on background`
				).toBeGreaterThanOrEqual(3);
				expect(
					ratio(tokens['--color-ring'], base[mode].background),
					`${label} ring on background`
				).toBeGreaterThanOrEqual(3);
				for (const token of GAME_RAMP_TOKENS) {
					expect(
						ratio(tokens[token], base[mode].card),
						`${label} ${token} on card`
					).toBeGreaterThanOrEqual(3);
					expect(
						ratio(tokens[token], base[mode].background),
						`${label} ${token} on background`
					).toBeGreaterThanOrEqual(3);
				}
			}
		}
	});
});
