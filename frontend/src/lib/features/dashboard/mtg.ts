import type {
	DashboardCatalogBreakdown,
	DashboardDistribution
} from '@spellbook/contracts/dashboard.ts';
import type { MessageKey } from '#lib/i18n/messages.ts';

const typeColors: Record<string, string> = {
	Creature: '#35c897',
	Instant: '#5b9ff5',
	Sorcery: '#a77af4',
	Enchantment: '#f4865f',
	Artifact: '#ead88c',
	Land: '#929bad',
	Planeswalker: '#deb34b',
	Battle: '#d66d81',
	Other: '#727b8b',
	Unknown: '#999999'
};

const typeOrder = [
	'Creature',
	'Instant',
	'Sorcery',
	'Enchantment',
	'Artifact',
	'Land',
	'Planeswalker',
	'Battle',
	'Other',
	'Unknown'
];

const manaSymbols: Record<string, string> = {
	White: 'w',
	Blue: 'u',
	Black: 'b',
	Red: 'r',
	Green: 'g',
	Multicolor: 'multicolor',
	Colorless: 'c'
};

const manaColors: Record<string, string> = {
	White: 'var(--color-chart-mana-white)',
	Blue: 'var(--color-chart-mana-blue)',
	Black: 'var(--color-chart-mana-black)',
	Red: 'var(--color-chart-mana-red)',
	Green: 'var(--color-chart-mana-green)',
	Multicolor: 'var(--color-chart-mana-gold)',
	Colorless: 'var(--color-chart-mana-colorless)'
};

export interface MtgTypeDistribution {
	label: string;
	value: number;
	color: string;
}

/** MTG primary types mapped to their stable chart colors. */
export function mtgTypeColor(type: string): string {
	return typeColors[type] ?? '#727b8b';
}

/** Zero values stay available to the chart; visible legend entries retain canonical order. */
export function mtgTypeDistributions(
	breakdown: DashboardCatalogBreakdown | null
): MtgTypeDistribution[] {
	return (breakdown?.primaryTypes ?? []).map((item) => ({
		label: item.label,
		value: item.quantity,
		color: mtgTypeColor(item.label)
	}));
}

export function visibleMtgTypes(types: readonly MtgTypeDistribution[]): MtgTypeDistribution[] {
	return types
		.filter((item) => item.value > 0)
		.sort((a, b) => typeOrder.indexOf(a.label) - typeOrder.indexOf(b.label));
}

export function visibleMtgColors(
	colors: readonly DashboardDistribution[]
): readonly DashboardDistribution[] {
	return colors.filter((item) => item.label !== 'Unknown' || item.quantity > 0);
}

export function mtgTypeSymbol(type: string): string | undefined {
	return manaSymbols[type];
}

export function mtgManaSymbol(color: string): string | undefined {
	return manaSymbols[color];
}

export function mtgManaColor(color: string): string {
	return manaColors[color] ?? 'var(--color-text-muted)';
}

export function mtgSetName(breakdown: DashboardCatalogBreakdown | null, code: string): string {
	return breakdown?.setNames[code] ?? code.toUpperCase();
}

export function mtgCategoryMessageKey(kind: 'type' | 'color', id: string): MessageKey {
	return `${kind}.${id}` as MessageKey;
}
