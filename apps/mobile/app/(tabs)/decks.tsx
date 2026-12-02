import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList } from 'react-native';
import { deckFormats } from '../../src/deck';
import { errorMessage } from '../../src/i18n';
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
	const [page, setPage] = useState({ q: '', offset: 0 });
	const offset = page.q === q ? page.offset : 0;
	const load = useCallback(
		(signal: AbortSignal) =>
			api('get', '/api/v1/mtg/deck-library', {
				query: { dirQ: q, offset, limit: size },
				signal
			}),
		[api, offset, q]
	);
	const { state, refresh } = useResource(load);

	return (
		<>
			<NewDeck
				created={refresh}
				offline={state.status === 'error' || (state.status === 'ready' && state.offline)}
			/>
			<Field label={t('searchDecks')} value={query} onChangeText={setQuery} maxLength={200} />
			{state.status === 'loading' || q !== query.trim() ? (
				<Loading />
			) : state.status === 'error' ? (
				<>
					<Problem error={state.error} retry={refresh} />
					{offset > 0 && (
						<Button label={t('previous')} onPress={() => setPage({ q, offset: offset - size })} />
					)}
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
							change={(next) => setPage({ q, offset: next })}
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
			<Copy kind="title">{t('decks')}</Copy>
			{session ? <Directory key={session.user.accountId} /> : <Gate />}
		</Screen>
	);
}
