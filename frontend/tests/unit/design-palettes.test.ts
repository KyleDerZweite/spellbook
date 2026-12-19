import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio, parseColor } from '../../src/lib/theme/contrast.ts';
import { GAME_RAMP_TOKENS, GAME_SLOT_SHAPES, PALETTE_GAMES } from '../../src/lib/theme/palette.ts';

const appCss = readFileSync(new URL('../../src/app.css', import.meta.url), 'utf8');
const paletteCss = readFileSync(
	new URL('../../src/lib/theme/palettes.css', import.meta.url),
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
	// MTG is the base palette: its single source of truth is app.css.
	if (game === 'mtg') {
		const block =
			mode === 'light'
				? themeBlock(appCss, /html\.light\s*\{([\s\S]*?)\n\}/)
				: themeBlock(appCss, /@theme\s*\{([\s\S]*?)\n\}/);
		return Object.fromEntries(
			[...block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [
				name,
				value.trim()
			])
		);
	}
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

function ratio(foreground: string, background: string): number {
	const first = parseColor(foreground);
	const second = parseColor(background);
	if (!first || !second) throw new Error(`Unparseable color: ${foreground} / ${background}`);
	return contrastRatio(first, second);
}

describe('game palettes', () => {
	it('keeps MTG defined only in app.css, never duplicated in palettes.css', () => {
		expect(paletteCss).not.toContain("data-palette='mtg'");
	});

	it('gives every ramp slot one unique shape', () => {
		expect(GAME_SLOT_SHAPES).toHaveLength(GAME_RAMP_TOKENS.length);
		expect(new Set(GAME_SLOT_SHAPES).size).toBe(GAME_SLOT_SHAPES.length);
	});

	it('keeps the signal accent distinct from every ramp slot', () => {
		for (const game of PALETTE_GAMES) {
			for (const mode of ['dark', 'light'] as const) {
				const tokens = paletteTokens(mode, game);
				for (const token of GAME_RAMP_TOKENS) {
					expect(
						rgbDistance(tokens['--color-primary'], tokens[token]),
						`${mode} ${game} primary vs ${token}`
					).toBeGreaterThanOrEqual(45);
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
