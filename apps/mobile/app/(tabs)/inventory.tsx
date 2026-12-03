import { Minus, Plus, RefreshCw } from 'lucide-react-native';
import { useCallback, useState, type ReactNode } from 'react';
import { Alert, FlatList, Keyboard, View } from 'react-native';
import type { Schema } from '../../src/api';
import { useInventoryWrites } from '../../src/inventory-writes';
import {
	AppliedFilters,
	ListFilterOverlay,
	ListHeader,
	type FilterChip
} from '../../src/list-header';
import { useDebounced, useResource } from '../../src/resource';
import { useApp } from '../../src/session';
import {
	Button,
	Copy,
	Field,
	Gate,
	InventoryWriteStatus,
	Item,
	Loading,
	Pagination,
	Problem,
	Row,
	Screen,
	SegmentedControl,
	listStyle
} from '../../src/ui';

type Entry = Pick<
	Schema<'InventoryWindowEntry'>,
	'id' | 'name' | 'setCode' | 'imageUri' | 'finish' | 'condition' | 'quantity'
>;
type Finish = Schema<'InventoryWindowQuery'>['finish'];
type Condition = Schema<'InventoryWindowQuery'>['condition'];
type Group = Pick<Schema<'InventoryGroupCount'>, 'id' | 'name'>;
type ViewMode = 'cards' | 'groups' | 'boxes';
const size = 50;
type CardFilters = { finish: Finish; condition: Condition; setCode: string };
const defaultFilters: CardFilters = {
	finish: 'all',
	condition: 'all',
	setCode: ''
};

function InventoryFilterOptions({
	filters,
	change,
	active
}: {
	filters: CardFilters;
	change: (filters: CardFilters) => void;
	active: boolean;
}) {
	const { t } = useApp();
	const [setDraft, setSetDraft] = useState(filters.setCode.toUpperCase());
	const normalize = (value: string) => value.trim().toLowerCase();
	const valid = (value: string) => /^[a-z0-9]{0,12}$/.test(value);
	const commit = (next: CardFilters) => {
		Keyboard.dismiss();
		change(next);
	};
	const applySet = (value: string) => {
		const setCode = normalize(value);
		if (valid(setCode)) commit({ ...filters, setCode });
	};
	const validDraft = valid(normalize(setDraft));

	return (
		<>
			<Copy kind="heading">{t('finish')}</Copy>
			<SegmentedControl
				label={t('finish')}
				options={(['all', 'nonfoil', 'foil'] as const).map((value) => ({
					value,
					label: t(value)
				}))}
				selected={filters.finish}
				onSelect={(finish) => commit({ ...filters, finish })}
			/>
			<Copy kind="heading">{t('condition')}</Copy>
			<Row>
				{(['all', 'NM', 'LP', 'MP', 'HP', 'DMG'] as const).map((condition) => (
					<Button
						key={condition}
						label={condition === 'all' ? t('all') : condition}
						selected={filters.condition === condition}
						onPress={() => commit({ ...filters, condition })}
						compact
					/>
				))}
			</Row>
			<Field
				label={t('setCode')}
				autoCapitalize="characters"
				autoCorrect={false}
				returnKeyType="done"
				submitBehavior="submit"
				value={setDraft}
				onChangeText={setSetDraft}
				onSubmitEditing={({ nativeEvent }) => applySet(nativeEvent.text)}
				maxLength={12}
			/>
			{!validDraft && <Copy kind="danger">{t('invalidSetCode')}</Copy>}
			<Row>
				<Button
					compact
					label={t('applySetCode')}
					disabled={!validDraft}
					onPress={() => applySet(setDraft)}
				/>
				<Button
					compact
					label={t('clearFilters')}
					disabled={!active}
					onPress={() => commit(defaultFilters)}
				/>
			</Row>
		</>
	);
}

function InventoryCards({
	group,
	clearGroup,
	viewSelector,
	searchOpen,
	toggleSearch,
	filtersOpen,
	setFiltersOpen
}: {
	group?: Group;
	clearGroup: () => void;
	viewSelector: ReactNode;
	searchOpen: boolean;
	toggleSearch: () => void;
	filtersOpen: boolean;
	setFiltersOpen: (open: boolean) => void;
}) {
	const { api, cache, colors, t } = useApp();
	const [query, setQuery] = useState('');
	const [filters, setFilters] = useState(defaultFilters);
	const { finish, condition, setCode } = filters;
	const [offset, setOffset] = useState(0);
	const { send, status, version } = useInventoryWrites();
	const blocked = status?.phase === 'sending' || status?.phase === 'uncertain';
	const q = useDebounced(query.trim());
	const settled = q === query.trim();
	const key = JSON.stringify([q, finish, condition, setCode, group?.id]);
	const changeFilters = (next: CardFilters) => {
		setFilters(next);
		setOffset(0);
		setFiltersOpen(false);
	};
	const chips: FilterChip[] = [];
	if (finish !== 'all') {
		chips.push({
			key: 'finish',
			label: t(finish),
			remove: () => changeFilters({ ...filters, finish: 'all' })
		});
	}
	if (condition !== 'all') {
		chips.push({
			key: 'condition',
			label: condition,
			remove: () => changeFilters({ ...filters, condition: 'all' })
		});
	}
	if (setCode) {
		chips.push({
			key: 'setCode',
			label: setCode.toUpperCase(),
			remove: () => changeFilters({ ...filters, setCode: '' })
		});
	}

	const load = useCallback(
		async (signal: AbortSignal) => {
			const result = await api('get', '/api/v1/mtg/inventory', {
				query: {
					q,
					finish,
					condition,
					set: setCode ? [setCode] : undefined,
					group: group?.id,
					offset,
					limit: size
				},
				signal
			});
			const entries: Entry[] = result.entries.map(
				({ id, name, setCode, imageUri, finish, condition, quantity }) => ({
					id,
					name,
					setCode,
					imageUri,
					finish,
					condition,
					quantity
				})
			);
			return { entries, total: result.matching.entryCount };
		},
		[api, condition, finish, group?.id, offset, q, setCode]
	);
	const { state, refresh } = useResource(load, {
		enabled: settled,
		cache,
		cacheKey: `inventory:${key}:${offset}`,
		revision: version
	});

	const change = (entry: Entry, delta: -1 | 1, remove = false) => {
		if (state.status !== 'ready' || state.offline || blocked) return;
		const path = { entryId: entry.id };
		const expectedQuantity = entry.quantity;
		send({
			name: entry.name,
			success: 'saved',
			perform: (api, requestId) =>
				remove
					? api('delete', '/api/v1/mtg/inventory/{entryId}', {
							path,
							body: { requestId, expectedQuantity }
						})
					: api('patch', '/api/v1/mtg/inventory/{entryId}', {
							path,
							body: { requestId, delta }
						})
		});
	};

	const nudge = (entry: Entry, delta: -1 | 1) => {
		if (delta === -1 && entry.quantity === 1) {
			Alert.alert(t('removeLast'), entry.name, [
				{ text: t('cancel'), style: 'cancel' },
				{
					text: t('remove'),
					style: 'destructive',
					onPress: () => change(entry, delta, true)
				}
			]);
		} else {
			change(entry, delta);
		}
	};

	return (
		<>
			<ListHeader
				title={t('inventory')}
				search={{
					label: t('searchInventory'),
					expanded: searchOpen,
					active: Boolean(query.trim()),
					onPress: toggleSearch
				}}
				filter={{
					label: t('filters'),
					expanded: filtersOpen,
					active: chips.length > 0,
					onPress: () => setFiltersOpen(true)
				}}
			>
				<Button
					compact
					label={t('refresh')}
					icon={<RefreshCw size={19} color={colors.text} />}
					disabled={status?.phase === 'sending'}
					onPress={refresh}
				/>
			</ListHeader>
			{viewSelector}
			{group && (
				<Row>
					<Copy kind="heading">{group.name}</Copy>
					<Button label={t('close')} onPress={clearGroup} />
				</Row>
			)}
			{searchOpen && (
				<Field
					autoFocus
					returnKeyType="search"
					label={t('searchInventory')}
					value={query}
					onChangeText={(text) => {
						if (text.trim() !== query.trim()) setOffset(0);
						setQuery(text);
					}}
					maxLength={300}
				/>
			)}
			<AppliedFilters chips={chips} />
			{filtersOpen && (
				<ListFilterOverlay onClose={() => setFiltersOpen(false)}>
					<InventoryFilterOptions
						filters={filters}
						change={changeFilters}
						active={chips.length > 0}
					/>
				</ListFilterOverlay>
			)}
			<InventoryWriteStatus offline={state.status === 'ready' && state.offline} />
			{state.status === 'loading' || !settled ? (
				<Loading />
			) : state.status === 'error' ? (
				<>
					<Problem error={state.error} retry={refresh} />
					{offset > 0 && <Button label={t('previous')} onPress={() => setOffset(offset - size)} />}
				</>
			) : (
				<>
					{state.offline && <Copy kind="accent">{t('offline')}</Copy>}
					<FlatList
						key={`${key}:${offset}`}
						data={state.data.entries}
						keyExtractor={(entry) => entry.id}
						keyboardShouldPersistTaps="handled"
						contentContainerStyle={listStyle}
						ListEmptyComponent={<Copy kind="muted">{t('noEntries')}</Copy>}
						ListFooterComponent={
							<Pagination offset={offset} size={size} total={state.data.total} change={setOffset} />
						}
						renderItem={({ item }) => (
							<Item
								title={item.name}
								subtitle={`${item.setCode.toUpperCase()} · ${t(item.finish)} · ${item.condition}`}
								image={item.imageUri}
								right={
									<View style={{ alignItems: 'center', gap: 3 }}>
										<Copy kind="muted">
											{item.quantity} {t('copies')}
										</Copy>
										<View style={{ flexDirection: 'row', gap: 5 }}>
											<Button
												label={t('minus')}
												icon={<Minus color={colors.text} size={17} />}
												disabled={state.offline || blocked}
												onPress={() => nudge(item, -1)}
												compact
											/>
											<Button
												label={t('plus')}
												icon={<Plus color={colors.text} size={17} />}
												disabled={state.offline || blocked}
												onPress={() => nudge(item, 1)}
												compact
											/>
										</View>
									</View>
								}
							/>
						)}
					/>
				</>
			)}
		</>
	);
}

function Groups({ select }: { select: (group: Group) => void }) {
	const { api, cache, t } = useApp();
	const { version } = useInventoryWrites();
	const [offset, setOffset] = useState(0);
	const load = useCallback(
		(signal: AbortSignal) =>
			api('get', '/api/v1/mtg/inventory/groups', {
				query: { offset, limit: size },
				signal
			}),
		[api, offset]
	);
	const { state, refresh } = useResource(load, {
		cache,
		cacheKey: `groups:${offset}`,
		revision: version
	});
	if (state.status === 'loading') return <Loading />;
	if (state.status === 'error')
		return (
			<>
				<Problem error={state.error} retry={refresh} />
				{offset > 0 && <Button label={t('previous')} onPress={() => setOffset(offset - size)} />}
			</>
		);
	return (
		<>
			{state.offline && <Copy kind="accent">{t('offline')}</Copy>}
			<FlatList
				data={state.data.groups}
				keyExtractor={(item) => item.id}
				contentContainerStyle={listStyle}
				ListEmptyComponent={<Copy kind="muted">{t('noGroups')}</Copy>}
				ListFooterComponent={
					<Pagination offset={offset} size={size} total={state.data.count} change={setOffset} />
				}
				renderItem={({ item }) => (
					<Item
						title={item.name}
						subtitle={`${item.quantity} ${t('copies')}`}
						onPress={() => select(item)}
					/>
				)}
			/>
		</>
	);
}

function Boxes() {
	const { api, cache, session, t } = useApp();
	const load = useCallback(
		(signal: AbortSignal) => api('get', '/api/v1/mtg/physical-boxes', { signal }),
		[api]
	);
	const { state, refresh } = useResource(load, {
		enabled: !session?.device,
		cache,
		cacheKey: 'boxes'
	});
	if (session?.device) return <Copy kind="muted">{t('boxesOwner')}</Copy>;
	if (state.status === 'loading') return <Loading />;
	if (state.status === 'error') return <Problem error={state.error} retry={refresh} />;
	return (
		<>
			{state.offline && <Copy kind="accent">{t('offline')}</Copy>}
			<FlatList
				data={state.data}
				keyExtractor={(item) => item.id}
				contentContainerStyle={listStyle}
				ListEmptyComponent={<Copy kind="muted">{t('noBoxes')}</Copy>}
				renderItem={({ item }) => (
					<Item title={item.name} subtitle={t(item.condition ? 'boxRule' : 'boxManual')} />
				)}
			/>
		</>
	);
}

function Inventory() {
	const { t } = useApp();
	const [view, setView] = useState<ViewMode>('cards');
	const [group, setGroup] = useState<Group>();
	const [searchOpen, setSearchOpen] = useState(false);
	const [filtersOpen, setFiltersOpen] = useState(false);
	const viewSelector = (
		<SegmentedControl
			tabs
			label={t('inventory')}
			options={(['cards', 'groups', 'boxes'] as const).map((value) => ({
				value,
				label: t(value)
			}))}
			selected={view}
			onSelect={(mode) => {
				setView(mode);
				setGroup(undefined);
				setSearchOpen(false);
				setFiltersOpen(false);
			}}
		/>
	);
	if (view === 'cards') {
		return (
			<InventoryCards
				key={group?.id}
				group={group}
				clearGroup={() => setGroup(undefined)}
				viewSelector={viewSelector}
				searchOpen={searchOpen}
				toggleSearch={() => setSearchOpen(!searchOpen)}
				filtersOpen={filtersOpen}
				setFiltersOpen={setFiltersOpen}
			/>
		);
	}
	return (
		<>
			<ListHeader
				title={t('inventory')}
				search={{
					label: t('searchInventory'),
					onPress: () => {
						setView('cards');
						setSearchOpen(true);
					}
				}}
				filter={{
					label: t('inventoryCardFilters'),
					onPress: () => {
						setView('cards');
						setFiltersOpen(true);
					}
				}}
			/>
			{viewSelector}
			{view === 'boxes' ? (
				<Boxes />
			) : (
				<Groups
					select={(next) => {
						setGroup(next);
						setView('cards');
					}}
				/>
			)}
		</>
	);
}

export default function InventoryScreen() {
	const { session, t } = useApp();
	return (
		<Screen inset>
			{session ? (
				<Inventory key={session.user.accountId} />
			) : (
				<>
					<ListHeader title={t('inventory')} />
					<Gate />
				</>
			)}
		</Screen>
	);
}
