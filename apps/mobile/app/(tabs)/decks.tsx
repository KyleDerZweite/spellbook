import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList } from 'react-native';
import type { paths } from '../../src/api.generated';
import { deckFormats } from '../../src/deck';
import { errorMessage, type Message } from '../../src/i18n';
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
	Item,
	Loading,
	Pagination,
	Panel,
	Problem,
	Row,
	Screen,
	listStyle
} from '../../src/ui';

const size = 40;
const directoryFormats = [...deckFormats, 'Pioneer', 'Legacy', 'Vintage', 'Brawl'].sort();
type DirectoryQuery = NonNullable<paths['/api/v1/mtg/deck-library']['get']['parameters']['query']>;
type Ownership = NonNullable<DirectoryQuery['dirOwnership']>;
type Sort = NonNullable<DirectoryQuery['dirSort']>;
const defaultSort: Sort = 'updated:desc';
const sortOptions = {
	'updated:desc': 'recentlyEdited',
	'name:asc': 'nameAscending',
	'name:desc': 'nameDescending'
} satisfies Record<Sort, Message>;
const ownershipOptions = {
	all: 'all',
	complete: 'ownershipComplete',
	'in-progress': 'ownershipInProgress'
} satisfies Record<Ownership, Message>;

function NewDeck({ created, offline }: { created: () => void; offline: boolean }) {
	const { api, session, t } = useApp();
	const [open, setOpen] = useState(false);
	const [name, setName] = useState('');
	const [format, setFormat] = useState(deckFormats[0]);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<unknown>();
	const readOnly = !!session?.readOnlyDemo || offline;

	const create = async () => {
		setBusy(true);
		setError(undefined);
		try {
			await api('post', '/api/v1/mtg/decks', {
				body: { name: name.trim(), format, description: '', assembled: false }
			});
			setName('');
			setOpen(false);
			created();
		} catch (failure) {
			setError(failure);
		} finally {
			setBusy(false);
		}
	};

	if (!open)
		return <Button label={t('newDeck')} disabled={readOnly} onPress={() => setOpen(true)} />;
	return (
		<Panel>
			<Field label={t('deckName')} value={name} onChangeText={setName} maxLength={200} />
			<Row>
				{deckFormats.map((value) => (
					<Button
						key={value}
						compact
						label={value}
						selected={format === value}
						onPress={() => setFormat(value)}
					/>
				))}
			</Row>
			{error ? <Copy kind="danger">{errorMessage(t, error)}</Copy> : null}
			<Row>
				<Button
					tone="primary"
					label={t('create')}
					disabled={readOnly || busy || !name.trim()}
					onPress={() => void create()}
				/>
				<Button label={t('cancel')} disabled={busy} onPress={() => setOpen(false)} />
			</Row>
		</Panel>
	);
}

function Directory() {
	const { api, t } = useApp();
	const router = useRouter();
	const [query, setQuery] = useState('');
	const q = useDebounced(query.trim());
	const settled = q === query.trim();
	const [offset, setOffset] = useState(0);
	const [searchOpen, setSearchOpen] = useState(false);
	const [filtersOpen, setFiltersOpen] = useState(false);
	const [format, setFormat] = useState('');
	const [ownership, setOwnership] = useState<Ownership>('all');
	const [sort, setSort] = useState<Sort>(defaultSort);
	const commit = (update: () => void) => {
		update();
		setOffset(0);
		setFiltersOpen(false);
	};
	const chips: FilterChip[] = [];
	if (format) {
		chips.push({
			key: 'format',
			label: format,
			remove: () => commit(() => setFormat(''))
		});
	}
	if (ownership !== 'all') {
		chips.push({
			key: 'ownership',
			label: t(ownershipOptions[ownership]),
			remove: () => commit(() => setOwnership('all'))
		});
	}
	if (sort !== defaultSort) {
		chips.push({
			key: 'sort',
			label: t(sortOptions[sort]),
			remove: () => commit(() => setSort(defaultSort))
		});
	}
	const load = useCallback(
		(signal: AbortSignal) =>
			api('get', '/api/v1/mtg/deck-library', {
				query: {
					dirQ: q,
					dirFormat: format,
					dirOwnership: ownership,
					dirSort: sort,
					offset,
					limit: size
				},
				signal
			}),
		[api, format, offset, ownership, q, sort]
	);
	const { state, refresh } = useResource(load, { enabled: settled });

	return (
		<>
			<ListHeader
				title={t('decks')}
				search={{
					label: t('searchDecks'),
					expanded: searchOpen,
					active: Boolean(query.trim()),
					onPress: () => setSearchOpen(!searchOpen)
				}}
				filter={{
					label: t('filters'),
					expanded: filtersOpen,
					active: chips.length > 0,
					onPress: () => setFiltersOpen(true)
				}}
			/>
			{searchOpen && (
				<Field
					autoFocus
					returnKeyType="search"
					label={t('searchDecks')}
					value={query}
					onChangeText={(text) => {
						if (text.trim() !== query.trim()) setOffset(0);
						setQuery(text);
					}}
					maxLength={200}
				/>
			)}
			<AppliedFilters chips={chips} />
			{filtersOpen && (
				<ListFilterOverlay onClose={() => setFiltersOpen(false)}>
					<Copy kind="heading">{t('format')}</Copy>
					<Row>
						{['', ...directoryFormats].map((value) => (
							<Button
								key={value}
								compact
								label={value || t('allFormats')}
								selected={format === value}
								onPress={() => commit(() => setFormat(value))}
							/>
						))}
					</Row>
					<Copy kind="heading">{t('ownership')}</Copy>
					<Row>
						{(Object.keys(ownershipOptions) as Ownership[]).map((value) => (
							<Button
								key={value}
								compact
								label={t(ownershipOptions[value])}
								selected={ownership === value}
								onPress={() => commit(() => setOwnership(value))}
							/>
						))}
					</Row>
					<Copy kind="heading">{t('sort')}</Copy>
					<Row>
						{(Object.keys(sortOptions) as Sort[]).map((value) => (
							<Button
								key={value}
								compact
								label={t(sortOptions[value])}
								selected={sort === value}
								onPress={() => commit(() => setSort(value))}
							/>
						))}
					</Row>
					<Row>
						<Button
							compact
							label={t('clearFilters')}
							disabled={!chips.length}
							onPress={() =>
								commit(() => {
									setFormat('');
									setOwnership('all');
									setSort(defaultSort);
								})
							}
						/>
					</Row>
				</ListFilterOverlay>
			)}
			<NewDeck
				created={refresh}
				offline={state.status === 'error' || (state.status === 'ready' && state.offline)}
			/>
			{state.status === 'loading' || !settled ? (
				<Loading />
			) : state.status === 'error' ? (
				<>
					<Problem error={state.error} retry={refresh} />
					{offset > 0 && <Button label={t('previous')} onPress={() => setOffset(offset - size)} />}
				</>
			) : (
				<FlatList
					key={`${q}:${offset}`}
					data={state.data.items}
					keyExtractor={(deck) => deck.id}
					keyboardShouldPersistTaps="handled"
					contentContainerStyle={listStyle}
					ListEmptyComponent={<Copy kind="muted">{t('noDecks')}</Copy>}
					ListFooterComponent={
						<Pagination
							offset={offset}
							size={size}
							total={state.data.matchingTotal}
							change={setOffset}
						/>
					}
					renderItem={({ item }) => (
						<Item
							title={item.name}
							subtitle={`${item.format} · ${t(item.assembled ? 'assembled' : 'unassembled')}`}
							image={item.imageUri}
							onPress={() => router.push({ pathname: '/deck/[id]', params: { id: item.id } })}
						/>
					)}
				/>
			)}
		</>
	);
}

export default function DecksScreen() {
	const { t, session } = useApp();
	return (
		<Screen inset>
			{session ? (
				<Directory key={session.user.accountId} />
			) : (
				<>
					<ListHeader title={t('decks')} />
					<Gate />
				</>
			)}
		</Screen>
	);
}
