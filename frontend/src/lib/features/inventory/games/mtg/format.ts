import { useLanguage } from '#lib/i18n/context.ts';
import type { InventoryMetadataKind } from '#lib/inventory/filter-shortcuts.ts';

export const mtgConditionLabels = {
	NM: 'ui.Near.Mint',
	LP: 'ui.Lightly.Played',
	MP: 'ui.Moderately.Played',
	HP: 'ui.Heavily.Played',
	DMG: 'ui.Damaged'
} as const;

export function mtgFinishLabel(language: ReturnType<typeof useLanguage>, finish: string): string {
	return language.t(finish === 'foil' ? 'notice.Foil' : 'notice.Nonfoil');
}

export function mtgMetadataLabel(
	language: ReturnType<typeof useLanguage>,
	kind: InventoryMetadataKind | string,
	value: string
): string {
	return kind === 'set'
		? value.toUpperCase()
		: kind === 'finish'
			? mtgFinishLabel(language, value)
			: value;
}

export function mtgSetName(
	sets: ReadonlyArray<{ code: string; name: string }>,
	code: string
): string {
	return sets.find((set) => set.code === code.toLowerCase())?.name ?? code.toUpperCase();
}

export function mtgSortLabel(
	language: ReturnType<typeof useLanguage>,
	value: 'name' | 'set' | 'newest' | 'finish' | 'condition' | 'quantity'
): string {
	const keys = {
		name: 'ui.Name',
		set: 'ui.Set',
		newest: 'ui.Newest',
		finish: 'inventory.label.finish',
		condition: 'inventory.label.condition',
		quantity: 'ui.Quantity'
	} as const;
	return language.t(keys[value]);
}
