import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, SectionList, View } from 'react-native';
import type { Schema } from '../../src/api';
import { addDeckCard, deckRoles } from '../../src/deck';
import { errorMessage } from '../../src/i18n';
import { useInventoryWrites } from '../../src/inventory-writes';
import { useDebounced, useResource } from '../../src/resource';
import { useApp } from '../../src/session';
import {
	Button,
	Copy,
	Field,
	InventoryWriteStatus,
	Item,
	Loading,
	Panel,
	Problem,
	Row,
	Screen,
	listStyle
} from '../../src/ui';

type DeckCard = Schema<'DeckCard'>;
type Deck = Schema<'DeckSnapshot'>['decks'][number];

function DeckControls({
	deck,
	disabled,
	changed
}: {
	deck: Deck;
	disabled: boolean;
	changed: () => void;
}) {
	const { api, t } = useApp();
	const router = useRouter();
	const [name, setName] = useState<string>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<unknown>();
	const blocked = disabled || busy;

	const run = async (action: () => Promise<unknown>, after: () => void) => {
		setBusy(true);
		setError(undefined);
		try {
			await action();
			after();
		} catch (failure) {
			setError(failure);
		} finally {
			setBusy(false);
		}
	};
	const patch = (body: Schema<'DeckPatchRequest'>, after = () => {}) =>
		void run(
			() =>
				api('patch', '/api/v1/mtg/decks/{deckId}', {
					path: { deckId: deck.id },
					body
				}),
			() => {
				after();
				changed();
			}
		);
	const remove = () =>
		Alert.alert(t('deleteDeck'), t('deleteDeckConfirm'), [
			{ text: t('cancel'), style: 'cancel' },
			{
				text: t('delete'),
				style: 'destructive',
				onPress: () =>
					void run(
						() =>
							api('delete', '/api/v1/mtg/decks/{deckId}', {
								path: { deckId: deck.id }
							}),
						() => (router.canGoBack() ? router.back() : router.replace('/decks'))
					)
			}
		]);

	return (
		<>
			{name === undefined ? (
				<Copy kind="title">{deck.name}</Copy>
			) : (
				<>
					<Field label={t('deckName')} value={name} onChangeText={setName} maxLength={200} />
					<Row>
						<Button
							tone="primary"
							label={t('save')}
							disabled={blocked || !name.trim()}
							onPress={() => patch({ name: name.trim() }, () => setName(undefined))}
						/>
						<Button label={t('cancel')} disabled={busy} onPress={() => setName(undefined)} />
					</Row>
				</>
			)}
			<Copy kind="muted">
				{deck.format} · {t(deck.assembled ? 'assembled' : 'unassembled')}
			</Copy>
			<Row>
				<Button
					compact
					label={t('rename')}
					disabled={blocked || name !== undefined}
					onPress={() => setName(deck.name)}
				/>
				<Button
					compact
					label={t(deck.assembled ? 'markUnassembled' : 'markAssembled')}
					disabled={blocked}
					onPress={() => patch({ assembled: !deck.assembled })}
				/>
				<Button compact tone="danger" label={t('delete')} disabled={blocked} onPress={remove} />
			</Row>
			{error ? <Copy kind="danger">{errorMessage(t, error)}</Copy> : null}
		</>
	);
}

function AddCard({ deckId, disabled }: { deckId: string; disabled: boolean }) {
	const { guestApi, t } = useApp();
	const { send } = useInventoryWrites();
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState('');
	const q = useDebounced(query.trim());
	const load = useCallback(
		(signal: AbortSignal) =>
			guestApi('get', '/api/v1/mtg/catalog/search', {
				query: { q, limit: 10 },
				signal
			}),
		[guestApi, q]
	);
	const { state, refresh } = useResource(load, {
		enabled: open && q.length > 0
	});

	if (!open)
		return <Button label={t('addCard')} disabled={disabled} onPress={() => setOpen(true)} />;
	return (
		<Panel>
			<Field label={t('searchCards')} value={query} onChangeText={setQuery} maxLength={200} />
			{!q ? null : state.status === 'loading' || q !== query.trim() ? (
				<Loading />
			) : state.status === 'error' ? (
				<Problem error={state.error} retry={refresh} />
			) : state.data.hits.length ? (
				state.data.hits.map((card) => (
					<Item
						key={card.id}
						title={card.printed_name || card.name}
						subtitle={[card.set_code?.toUpperCase(), card.collector_number]
							.filter(Boolean)
							.join(' · ')}
						image={card.image_uri_small || card.image_uri}
						onPress={() => {
							if (disabled) return;
							send({
								name: card.name,
								success: 'addedToDeck',
								perform: (api, requestId) => addDeckCard(api, requestId, deckId, card, 'main')
							});
						}}
					/>
				))
			) : (
				<Copy kind="muted">{t('noCards')}</Copy>
			)}
			<Button label={t('close')} onPress={() => setOpen(false)} />
		</Panel>
	);
}

function Entry({
	item,
	disabled,
	editing,
	toggle
}: {
	item: DeckCard;
	disabled: boolean;
	editing: boolean;
	toggle: () => void;
}) {
	const { t } = useApp();
	const router = useRouter();
	const { send } = useInventoryWrites();
	const update = (body: Omit<Schema<'DeckCardUpdateRequest'>, 'requestId'>) =>
		send({
			name: item.name,
			success: 'saved',
			perform: (api, requestId) =>
				api('patch', '/api/v1/mtg/deck-cards/{entryId}', {
					path: { entryId: item.id },
					body: { ...body, requestId }
				})
		});
	const remove = () =>
		Alert.alert(t('remove'), t('removeDeckCard'), [
			{ text: t('cancel'), style: 'cancel' },
			{
				text: t('remove'),
				style: 'destructive',
				onPress: () =>
					send({
						name: item.name,
						success: 'saved',
						perform: (api, requestId) =>
							api('delete', '/api/v1/mtg/deck-cards/{entryId}', {
								path: { entryId: item.id },
								query: { requestId }
							})
					})
			}
		]);

	return (
		<View style={{ gap: 6 }}>
			<Item
				title={item.name}
				subtitle={item.setCode.toUpperCase()}
				image={item.imageUri}
				onPress={() =>
					router.push({
						pathname: '/printing/[id]',
						params: { id: item.catalogCardId }
					})
				}
				right={
					<Row>
						<Button
							compact
							label={t('minus')}
							icon={<Copy>−</Copy>}
							disabled={disabled}
							onPress={() => (item.quantity <= 1 ? remove() : update({ delta: -1 }))}
						/>
						<Copy>{item.quantity}×</Copy>
						<Button
							compact
							label={t('plus')}
							icon={<Copy>+</Copy>}
							disabled={disabled}
							onPress={() => update({ delta: 1 })}
						/>
						<Button
							compact
							label={t('editEntry')}
							icon={<Copy>⋯</Copy>}
							selected={editing}
							disabled={disabled}
							onPress={toggle}
						/>
					</Row>
				}
			/>
			{editing ? (
				<Row>
					{deckRoles.map((role) => (
						<Button
							key={role}
							compact
							label={t(role)}
							selected={item.role === role}
							disabled={disabled || item.role === role}
							onPress={() => update({ role })}
						/>
					))}
					<Button compact tone="danger" label={t('remove')} disabled={disabled} onPress={remove} />
				</Row>
			) : null}
		</View>
	);
}

function Availability({
	cards,
	counts
}: {
	cards: DeckCard[];
	counts: Schema<'DeckSnapshot'>['availability'];
}) {
	const { t } = useApp();
	const missing = cards.flatMap((card) => {
		const quantity = counts[card.id]?.missing ?? 0;
		return quantity > 0 ? [{ card, quantity }] : [];
	});
	const total = missing.reduce((sum, { quantity }) => sum + quantity, 0);

	return (
		<Panel>
			<Copy kind="heading">{t('missing')}</Copy>
			<Copy kind="muted">{total ? `${total} ${t('copies')}` : t('complete')}</Copy>
			{missing.map(({ card, quantity }) => (
				<Copy key={card.id}>
					{quantity} × {card.name}
				</Copy>
			))}
		</Panel>
	);
}

export default function DeckScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const { api, colors, session, t } = useApp();
	const router = useRouter();
	const { status, version } = useInventoryWrites();
	const [editing, setEditing] = useState<string>();
	const load = useCallback(
		(signal: AbortSignal) =>
			api('get', '/api/v1/mtg/decks/{deckId}', {
				path: { deckId: id },
				query: { selectedOnly: true, includeLegality: false },
				signal
			}),
		[api, id]
	);
	const { state, refresh } = useResource(load, { revision: version });
	if (state.status === 'loading')
		return (
			<Screen>
				<Loading />
			</Screen>
		);
	if (state.status === 'error')
		return (
			<Screen>
				<Problem error={state.error} retry={refresh} />
			</Screen>
		);
	const deck = state.data.decks.find((value) => value.id === id);
	if (!deck)
		return (
			<Screen>
				<Copy>{t('deckUnavailable')}</Copy>
			</Screen>
		);
	const cards = state.data.deckCards;
	const tokens = state.data.relatedTokens;
	const readOnly = !!session?.readOnlyDemo || state.offline;
	const writing = status?.phase === 'sending' || status?.phase === 'uncertain';
	const sections = deckRoles
		.map((role) => ({
			role,
			data: cards.filter((card) => card.role === role)
		}))
		.filter((section) => section.data.length || section.role === 'main');

	return (
		<Screen>
			<SectionList
				keyboardShouldPersistTaps="handled"
				sections={sections}
				keyExtractor={(card) => card.id}
				contentContainerStyle={listStyle}
				stickySectionHeadersEnabled={false}
				ListHeaderComponent={
					<View style={{ gap: 12, marginBottom: 12 }}>
						{state.offline && <Copy kind="accent">{t('offline')}</Copy>}
						<DeckControls deck={deck} disabled={readOnly || writing} changed={refresh} />
						<AddCard deckId={deck.id} disabled={readOnly || writing} />
						<InventoryWriteStatus offline={state.offline} />
						{deck.description ? <Copy>{deck.description}</Copy> : null}
						<Availability cards={cards} counts={state.data.availability} />
					</View>
				}
				renderSectionHeader={({ section }) => (
					<View style={{ paddingVertical: 5, backgroundColor: colors.background }}>
						<Copy kind="heading">
							{t(section.role)} · {section.data.reduce((sum, card) => sum + card.quantity, 0)}
						</Copy>
					</View>
				)}
				renderItem={({ item }) => (
					<Entry
						item={item}
						disabled={readOnly || writing}
						editing={editing === item.id}
						toggle={() => setEditing(editing === item.id ? undefined : item.id)}
					/>
				)}
				ListFooterComponent={
					<Panel style={{ marginTop: 12 }}>
						<Copy kind="heading">{t('tokens')}</Copy>
						{tokens.status === 'unavailable' ? (
							<Copy kind="muted">{t('unavailableTokens')}</Copy>
						) : null}
						{tokens.status === 'partial' ? <Copy kind="muted">{t('partialTokens')}</Copy> : null}
						{tokens.status === 'available' && !tokens.items.length ? (
							<Copy kind="muted">{t('noTokens')}</Copy>
						) : null}
						{tokens.items.map((item) => (
							<Item
								key={item.catalogCardId}
								title={item.name}
								image={item.faces[0]?.imageUriSmall ?? item.faces[0]?.imageUri ?? undefined}
								right={<Copy>{item.effectiveQuantity}×</Copy>}
								subtitle={item.setCode.toUpperCase()}
								onPress={() =>
									router.push({
										pathname: '/printing/[id]',
										params: { id: item.catalogCardId }
									})
								}
							/>
						))}
					</Panel>
				}
			/>
		</Screen>
	);
}
