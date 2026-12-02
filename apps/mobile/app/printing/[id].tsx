import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image } from 'react-native';
import type { Schema } from '../../src/api';
import { addDeckCard, deckRoles, type DeckRole } from '../../src/deck';
import { useInventoryWrites } from '../../src/inventory-writes';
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
	Panel,
	Problem,
	Row,
	Screen
} from '../../src/ui';

type Card = Schema<'CardDocument'>;
type Finish = NonNullable<Schema<'InventoryBatchItem'>['finish']>;

function AddPrinting({ printing }: { printing: Card }) {
	const { session, t } = useApp();
	const { status, send } = useInventoryWrites();
	const [selection, setSelection] = useState<Finish>();
	const blocked = status?.phase === 'sending' || status?.phase === 'uncertain';
	const finishes: Finish[] = [];
	if (printing.is_nonfoil_available) finishes.push('nonfoil');
	if (printing.is_foil_available) finishes.push('foil');
	const finish = selection ?? finishes[0];

	const add = () => {
		if (!finish || blocked) return;
		const item = {
			catalogCardId: printing.id,
			quantity: 1,
			finish,
			condition: 'NM' as const
		};
		send({
			name: printing.printed_name || printing.name,
			success: 'added',
			perform: (api, requestId) =>
				api('post', '/api/v1/mtg/inventory', {
					body: { requestId, source: 'mobile', items: [item] }
				})
		});
	};

	if (!session) return <Gate />;
	if (!finish)
		return (
			<>
				<Copy kind="muted">{t('noFinish')}</Copy>
				<InventoryWriteStatus />
			</>
		);
	return (
		<Panel>
			<Copy kind="muted">{t('condition')} · NM</Copy>
			<Row>
				{finishes.map((value) => (
					<Button
						key={value}
						label={t(value)}
						selected={finish === value}
						disabled={blocked}
						onPress={() => setSelection(value)}
					/>
				))}
			</Row>
			<Button tone="primary" label={t('add')} disabled={blocked} onPress={add} />
			<InventoryWriteStatus />
		</Panel>
	);
}

function AddToDeck({ printing }: { printing: Card }) {
	const { api, session, t } = useApp();
	const { status, send } = useInventoryWrites();
	const [deckId, setDeckId] = useState<string>();
	const [role, setRole] = useState<DeckRole>('main');
	const [search, setSearch] = useState('');
	const q = useDebounced(search.trim());
	const [page, setPage] = useState({ q: '', offset: 0 });
	const offset = page.q === q ? page.offset : 0;
	const load = useCallback(
		(signal: AbortSignal) =>
			api('get', '/api/v1/mtg/decks/choices', {
				query: { query: q || undefined, offset, limit: 50 },
				signal
			}),
		[api, offset, q]
	);
	const { state, refresh } = useResource(load, { enabled: !!session });
	const offline = state.status === 'ready' && state.offline;
	const blocked =
		!!session?.readOnlyDemo ||
		offline ||
		status?.phase === 'sending' ||
		status?.phase === 'uncertain';

	if (!session) return null;
	const decks = state.status === 'ready' ? state.data.items : [];
	const selected = decks.find((deck) => deck.id === deckId) ?? decks[0];
	return (
		<Panel>
			<Copy kind="heading">{t('addToDeck')}</Copy>
			<Field label={t('searchDecks')} value={search} onChangeText={setSearch} maxLength={200} />
			{state.status === 'loading' || q !== search.trim() ? (
				<Loading />
			) : state.status === 'error' ? (
				<Problem error={state.error} retry={refresh} />
			) : !selected ? (
				<>
					<Copy kind="muted">{t('noDecks')}</Copy>
					{offset > 0 && (
						<Button
							compact
							label={t('previous')}
							onPress={() => setPage({ q, offset: Math.max(0, offset - 50) })}
						/>
					)}
				</>
			) : (
				<>
					<Row>
						{decks.map((deck) => (
							<Button
								key={deck.id}
								compact
								label={deck.name}
								selected={selected.id === deck.id}
								disabled={blocked}
								onPress={() => setDeckId(deck.id)}
							/>
						))}
					</Row>
					{(offset > 0 || state.data.nextOffset !== null) && (
						<Row>
							<Button
								compact
								label={t('previous')}
								disabled={offset === 0}
								onPress={() => setPage({ q, offset: Math.max(0, offset - 50) })}
							/>
							<Button
								compact
								label={t('next')}
								disabled={state.data.nextOffset === null}
								onPress={() => setPage({ q, offset: state.data.nextOffset ?? offset })}
							/>
						</Row>
					)}
					<Row>
						{deckRoles.map((value) => (
							<Button
								key={value}
								compact
								label={t(value)}
								selected={role === value}
								disabled={blocked}
								onPress={() => setRole(value)}
							/>
						))}
					</Row>
					<Button
						tone="primary"
						label={t('addToDeck')}
						disabled={blocked}
						onPress={() =>
							send({
								name: `${printing.printed_name || printing.name} · ${selected.name}`,
								success: 'addedToDeck',
								perform: (writeApi, requestId) =>
									addDeckCard(writeApi, requestId, selected.id, printing, role)
							})
						}
					/>
				</>
			)}
			{offline && <Copy kind="accent">{t('offline')}</Copy>}
		</Panel>
	);
}

function Printings({ card, select }: { card: Card; select: (printing: Card) => void }) {
	const { guestApi, t } = useApp();
	const [offset, setOffset] = useState(0);
	const size = 25;
	const load = useCallback(
		(signal: AbortSignal) =>
			guestApi('get', '/api/v1/mtg/catalog/cards/{oracleId}/printings', {
				path: { oracleId: card.oracle_id },
				query: { limit: size, offset },
				signal
			}),
		[card.oracle_id, guestApi, offset]
	);
	const { state, refresh } = useResource(load);
	if (state.status === 'loading') return <Loading />;
	if (state.status === 'error') return <Problem error={state.error} retry={refresh} />;
	return (
		<>
			<Copy kind="heading">{t('printings')}</Copy>
			{state.data.hits.map((printing) => (
				<Item
					key={printing.id}
					title={printing.set_name || printing.name}
					subtitle={[
						printing.set_code?.toUpperCase(),
						printing.collector_number,
						printing.lang?.toUpperCase()
					]
						.filter(Boolean)
						.join(' · ')}
					image={printing.image_uri_small || printing.image_uri}
					onPress={() => select(printing)}
				/>
			))}
			<Pagination
				offset={offset}
				size={size}
				total={state.data.estimatedTotalHits}
				change={setOffset}
			/>
		</>
	);
}

function Printing({ initial }: { initial: Card }) {
	const { t } = useApp();
	const [printing, setPrinting] = useState(initial);
	const [showPrintings, setShowPrintings] = useState(false);
	return (
		<>
			<Copy kind="title">{printing.printed_name || printing.name}</Copy>
			<Copy kind="muted">
				{[
					printing.set_name,
					printing.set_code?.toUpperCase(),
					printing.collector_number,
					printing.lang?.toUpperCase()
				]
					.filter(Boolean)
					.join(' · ')}
			</Copy>
			{printing.image_uri ? (
				<Image
					source={{ uri: printing.image_uri }}
					accessibilityLabel={printing.name}
					resizeMode="contain"
					style={{
						height: 235,
						alignSelf: 'center',
						width: 176,
						borderRadius: 9
					}}
				/>
			) : null}
			{printing.type_line ? <Copy kind="heading">{printing.type_line}</Copy> : null}
			{printing.oracle_text ? <Copy>{printing.oracle_text}</Copy> : null}
			<AddPrinting key={printing.id} printing={printing} />
			<AddToDeck printing={printing} />
			<Button
				label={t(showPrintings ? 'close' : 'printings')}
				onPress={() => setShowPrintings(!showPrintings)}
			/>
			{showPrintings ? (
				<Printings
					card={initial}
					select={(next) => {
						setPrinting(next);
						setShowPrintings(false);
					}}
				/>
			) : null}
		</>
	);
}

export default function PrintingScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const { guestApi, preferences } = useApp();
	const load = useCallback(
		(signal: AbortSignal) =>
			guestApi('get', '/api/v1/mtg/catalog/printings/{printingId}', {
				path: { printingId: id },
				signal
			}),
		[guestApi, id]
	);
	const { state, refresh } = useResource(load, {
		enabled: !!preferences.origin
	});
	return (
		<Screen scroll>
			{!preferences.origin ? (
				<Gate />
			) : state.status === 'loading' ? (
				<Loading />
			) : state.status === 'error' ? (
				<Problem error={state.error} retry={refresh} />
			) : (
				<Printing key={state.data.id} initial={state.data} />
			)}
		</Screen>
	);
}
