import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import type { Schema } from './api';
import type { Message, Translate } from './i18n';
import { AppliedFilters, type FilterChip } from './list-header';
import { useApp } from './session';
import { Button, Copy, Row, SegmentedControl } from './ui';

export type CatalogFilters = Schema<'CatalogFilters'>;
type Color = Schema<'ColorMatch'>['any'][number];
type Logic = 'off' | 'or' | 'and' | 'not';
type Colors = Partial<Record<Color, Exclude<Logic, 'off'>>>;
type Language = NonNullable<CatalogFilters['languages']>[number];

export const defaultCatalogFilters: CatalogFilters = {};

const mana = {
	W: 'white',
	U: 'blue',
	B: 'black',
	R: 'red',
	G: 'green',
	C: 'colorless'
} satisfies Record<Color, Message>;
const chromatic = ['W', 'U', 'B', 'R', 'G'] as const;
const colorKeys: Color[] = [...chromatic, 'C'];
const rarities = {
	common: 'common',
	uncommon: 'uncommon',
	rare: 'rare',
	mythic: 'mythic'
} satisfies Record<NonNullable<CatalogFilters['rarities']>[number], Message>;
const types = {
	Creature: 'creature',
	Instant: 'instant',
	Sorcery: 'sorcery',
	Enchantment: 'enchantment',
	Artifact: 'artifact',
	Planeswalker: 'planeswalker',
	Land: 'land',
	Battle: 'battle',
	Kindred: 'kindred'
} satisfies Record<NonNullable<CatalogFilters['types']>[number], Message>;
const formats = {
	standard: 'Standard',
	pioneer: 'Pioneer',
	modern: 'Modern',
	legacy: 'Legacy',
	vintage: 'Vintage',
	commander: 'Commander',
	pauper: 'Pauper',
	brawl: 'Brawl'
} satisfies Record<NonNullable<CatalogFilters['legalities']>[number], string>;
const languages = {
	de: 'de',
	en: 'en',
	es: 'spanish',
	fr: 'french',
	it: 'italian',
	pt: 'portuguese',
	ja: 'japanese',
	ko: 'korean',
	ru: 'russian',
	zhs: 'chineseSimplified',
	zht: 'chineseTraditional',
	he: 'hebrew',
	la: 'latin',
	grc: 'ancientGreek',
	ar: 'arabic',
	sa: 'sanskrit',
	ph: 'phyrexian',
	qya: 'quenya',
	dw: 'dwarvish',
	tlh: 'klingon'
} satisfies Record<Language, Message>;

function hasColorMatch(match: CatalogFilters['colorMatch']): match is Schema<'ColorMatch'> {
	return Boolean(match?.any.length || match?.all.length || match?.not?.length);
}

export function hasCatalogFilters(filters: CatalogFilters) {
	const { colorMatch, languages, rarities, types, legalities } = filters;
	return Boolean(
		hasColorMatch(colorMatch) ||
		rarities?.length ||
		types?.length ||
		legalities?.length ||
		languages?.length
	);
}

function entries<Key extends string, Value extends string>(options: Record<Key, Value>) {
	return Object.entries(options) as [Key, Value][];
}

const colorFieldLabels = {
	color: 'printedColor',
	identity: 'colorIdentity'
} satisfies Record<Schema<'ColorMatch'>['field'], Message>;

function colorLabel(match: Schema<'ColorMatch'>, t: Translate) {
	const alternatives = match.any.map((color) => t(mana[color]));
	const terms = [
		...match.all.map((color) => t(mana[color])),
		...(match.not ?? []).map((color) => `${t('not')} ${t(mana[color])}`)
	];
	if (alternatives.length > 1) terms.unshift(`(${alternatives.join(` ${t('or')} `)})`);
	else if (alternatives[0]) terms.unshift(alternatives[0]);
	return `${t(colorFieldLabels[match.field])}: ${terms.join(` ${t('and')} `)}`;
}

export function CatalogFilterChips({
	filters,
	change
}: {
	filters: CatalogFilters;
	change: (filters: CatalogFilters) => void;
}) {
	const { t } = useApp();
	const toChips = <Value extends string>(
		key: string,
		selected: readonly Value[] = [],
		label: (value: Value) => string,
		update: (selection: Value[]) => void
	): FilterChip[] =>
		selected.map((value) => ({
			key: `${key}:${value}`,
			label: label(value),
			remove: () => update(selected.filter((item) => item !== value))
		}));

	const chips = [
		...toChips(
			'type',
			filters.types,
			(value) => t(types[value]),
			(types) => change({ ...filters, types })
		),
		...toChips(
			'rarity',
			filters.rarities,
			(value) => t(rarities[value]),
			(rarities) => change({ ...filters, rarities })
		),
		...toChips(
			'format',
			filters.legalities,
			(value) => formats[value],
			(legalities) => change({ ...filters, legalities })
		),
		...toChips(
			'language',
			filters.languages,
			(value) => t(languages[value]),
			(languages) => change({ ...filters, languages })
		)
	];
	const match = filters.colorMatch;
	if (hasColorMatch(match)) {
		chips.unshift({
			key: 'color',
			label: colorLabel(match, t),
			remove: () =>
				change({
					...filters,
					colorMatch: { field: match.field, any: [], all: [] }
				})
		});
	}
	return <AppliedFilters chips={chips} />;
}

function FilterGroup({ label, children }: PropsWithChildren<{ label: string }>) {
	const { colors } = useApp();
	const [expanded, setExpanded] = useState(false);
	const Chevron = expanded ? ChevronUp : ChevronDown;
	return (
		<>
			<Pressable
				accessibilityRole="button"
				accessibilityState={{ expanded }}
				onPress={() => setExpanded(!expanded)}
				style={styles.group}
			>
				<Copy kind="heading">{label}</Copy>
				<Chevron color={colors.muted} size={18} />
			</Pressable>
			{expanded && children}
		</>
	);
}

function FilterChoices<Value extends string>({
	options,
	selected = [],
	onChange
}: {
	options: ReadonlyArray<[Value, string]>;
	selected?: readonly Value[];
	onChange: (selection: Value[]) => void;
}) {
	return (
		<Row>
			{options.map(([value, label]) => {
				const active = selected.includes(value);
				return (
					<Button
						key={value}
						label={label}
						compact
						selected={active}
						onPress={() =>
							onChange(active ? selected.filter((item) => item !== value) : [...selected, value])
						}
					/>
				);
			})}
		</Row>
	);
}

export function CatalogFilterOptions({
	filters,
	change,
	clear
}: {
	filters: CatalogFilters;
	change: (filters: CatalogFilters) => void;
	clear: () => void;
}) {
	const { t } = useApp();
	const [field, setField] = useState(filters.colorMatch?.field ?? 'color');
	const [pendingColor, setPendingColor] = useState<Color>();
	const colors: Colors = {};
	for (const color of filters.colorMatch?.any ?? []) colors[color] = 'or';
	for (const color of filters.colorMatch?.all ?? []) colors[color] = 'and';
	for (const color of filters.colorMatch?.not ?? []) colors[color] = 'not';
	const colorCycleLocked = chromatic.every((color) => colors[color] !== undefined);
	const commitColor = (color: Color, logic: Logic) => {
		const next = { ...colors };
		if (logic === 'off') delete next[color];
		else next[color] = logic;
		if (Object.keys(next).length >= 2) {
			for (const value of chromatic) next[value] ??= 'not';
		}
		change({
			...filters,
			colorMatch: {
				field,
				any: colorKeys.filter((color) => next[color] === 'or'),
				all: colorKeys.filter((color) => next[color] === 'and'),
				not: colorKeys.filter((color) => next[color] === 'not')
			}
		});
	};
	const labelEntries = <Value extends string>(options: Record<Value, Message>) =>
		entries(options).map(([value, label]): [Value, string] => [value, t(label)]);

	return (
		<>
			<Row>
				<Button
					compact
					label={t('clearFilters')}
					disabled={!hasCatalogFilters(filters)}
					onPress={clear}
				/>
			</Row>
			<FilterGroup label={t('colors')}>
				<SegmentedControl
					label={t('colors')}
					options={[
						{ value: 'color', label: t('printedColor') },
						{ value: 'identity', label: t('colorIdentity') }
					]}
					selected={field}
					onSelect={setField}
				/>
				<Copy kind="muted">{t('colorFilterHelp')}</Copy>
				<Row>
					{entries(mana).map(([color, label]) => (
						<Button
							key={color}
							compact
							label={`${color} ${t(colors[color] ?? 'off')}`}
							accessibilityLabel={`${t(label)}, ${t(colors[color] ?? 'off')}`}
							selected={pendingColor === color}
							onPress={() => setPendingColor(color)}
						/>
					))}
				</Row>
				{pendingColor && (
					<>
						<Copy>{t('colorOperator').replace('{color}', t(mana[pendingColor]))}</Copy>
						<Row>
							{(['or', 'and', 'not', 'off'] as const).map((logic) => (
								<Button
									key={logic}
									compact
									label={t(logic)}
									selected={logic === (colors[pendingColor] ?? 'off')}
									disabled={
										logic === 'off' &&
										(!colors[pendingColor] || (colorCycleLocked && pendingColor !== 'C'))
									}
									onPress={() => commitColor(pendingColor, logic)}
								/>
							))}
						</Row>
					</>
				)}
			</FilterGroup>
			<FilterGroup label={t('rarity')}>
				<FilterChoices
					options={labelEntries(rarities)}
					selected={filters.rarities}
					onChange={(rarities) => change({ ...filters, rarities })}
				/>
			</FilterGroup>
			<FilterGroup label={t('cardType')}>
				<FilterChoices
					options={labelEntries(types)}
					selected={filters.types}
					onChange={(types) => change({ ...filters, types })}
				/>
			</FilterGroup>
			<FilterGroup label={t('legality')}>
				<FilterChoices
					options={entries(formats)}
					selected={filters.legalities}
					onChange={(legalities) => change({ ...filters, legalities })}
				/>
			</FilterGroup>
			<FilterGroup label={t('printingLanguage')}>
				<Row>
					<Button
						compact
						label={t('allLanguages')}
						selected={!filters.languages?.length}
						onPress={() => change({ ...filters, languages: [] })}
					/>
				</Row>
				<FilterChoices
					options={labelEntries(languages)}
					selected={filters.languages}
					onChange={(languages) => change({ ...filters, languages })}
				/>
			</FilterGroup>
		</>
	);
}

const styles = StyleSheet.create({
	group: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		minHeight: 44
	}
});
