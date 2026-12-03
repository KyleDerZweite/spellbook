import { setStringAsync } from 'expo-clipboard';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Check, ChevronDown, ChevronUp, Copy as CopyIcon, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
	AccessibilityInfo,
	Alert,
	Animated,
	BackHandler,
	Keyboard,
	PanResponder,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Schema } from '../../src/api';
import { addDeckCard, deckRoles, type DeckRole } from '../../src/deck';
import { useInventoryWrites } from '../../src/inventory-writes';
import { useDebounced, useResource } from '../../src/resource';
import { useApp } from '../../src/session';
import {
	Button,
	CardImage,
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
	Screen,
	SegmentedControl
} from '../../src/ui';

type Card = Schema<'CardDocument'>;
type Finish = NonNullable<Schema<'InventoryBatchItem'>['finish']>;
const sections = ['inventory', 'decks', 'printings'] as const;
type Section = (typeof sections)[number];

function printingTag(printing: Card) {
	return [printing.set_code?.toUpperCase(), printing.collector_number, printing.lang?.toUpperCase()]
		.filter(Boolean)
		.join(' · ');
}

function AddPrinting({ printing }: { printing: Card }) {
	const { session, t } = useApp();
	const { status, send } = useInventoryWrites();
	const [selection, setSelection] = useState<Finish>();
	const blocked =
		!!session?.readOnlyDemo || status?.phase === 'sending' || status?.phase === 'uncertain';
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
	if (session.readOnlyDemo) return <Copy kind="muted">{t('demoReadOnly')}</Copy>;
	if (!finish) return <Copy kind="muted">{t('noFinish')}</Copy>;
	return (
		<Panel>
			<Copy kind="muted">{t('condition')} · NM</Copy>
			<SegmentedControl
				label={t('finish')}
				options={finishes.map((value) => ({ value, label: t(value) }))}
				selected={finish}
				disabled={blocked}
				onSelect={setSelection}
			/>
			<Button tone="primary" label={t('add')} disabled={blocked} onPress={add} />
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

	if (!session) return <Gate />;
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
			{session.readOnlyDemo && <Copy kind="muted">{t('demoReadOnly')}</Copy>}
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
			{state.data.hits.map((printing) => (
				<Item
					key={printing.id}
					title={printing.set_name || printing.name}
					subtitle={printingTag(printing)}
					selected={printing.id === card.id}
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

function PrintingImage({
	printing,
	width,
	height
}: {
	printing: Card;
	width: number;
	height: number;
}) {
	const [imageFailed, setImageFailed] = useState(false);
	const name = printing.printed_name || printing.name;
	const image = printing.image_uri || printing.image_uri_small;
	return image && !imageFailed ? (
		<CardImage
			uri={image}
			accessible
			accessibilityRole="image"
			accessibilityLabel={[name, printing.type_line, printing.oracle_text]
				.filter(Boolean)
				.join('\n')}
			onError={() => setImageFailed(true)}
			resizeMode="contain"
			style={{ width: Math.max(0, width - 8), height: Math.max(0, height - 8) }}
		/>
	) : (
		<ScrollView contentContainerStyle={styles.fallback}>
			<Panel>
				<Copy kind="heading">{name}</Copy>
				{printing.type_line ? <Copy>{printing.type_line}</Copy> : null}
				{printing.oracle_text ? <Copy>{printing.oracle_text}</Copy> : null}
			</Panel>
		</ScrollView>
	);
}

function Printing({ printing, select }: { printing: Card; select: (printing: Card) => void }) {
	const { colors, t } = useApp();
	const [layout, setLayout] = useState({ width: 0, height: 0 });
	const [handleHeight, setHandleHeight] = useState(60);
	const [expanded, setExpanded] = useState(false);
	const [section, setSection] = useState<Section>('inventory');
	const [reduceMotion, setReduceMotion] = useState(false);
	const position = useRef(new Animated.Value(0)).current;
	const sheetHeight = Math.min(layout.height, Math.max(330, handleHeight, layout.height * 0.63));
	const travel = Math.max(0, sheetHeight - handleHeight);

	useEffect(() => {
		let mounted = true;
		void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
			if (mounted) setReduceMotion(enabled);
		});
		const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
		return () => {
			mounted = false;
			subscription.remove();
		};
	}, []);

	const snap = useCallback(
		(open: boolean) => {
			if (!open) Keyboard.dismiss();
			setExpanded(open);
			if (reduceMotion) position.setValue(open ? 1 : 0);
			else {
				Animated.timing(position, {
					toValue: open ? 1 : 0,
					duration: 190,
					useNativeDriver: true,
					isInteraction: false
				}).start();
			}
		},
		[position, reduceMotion]
	);
	useFocusEffect(
		useCallback(() => {
			if (!expanded) return;
			const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
				snap(false);
				return true;
			});
			return () => subscription.remove();
		}, [expanded, snap])
	);

	const drag = useMemo(() => {
		let start = expanded ? 1 : 0;
		const direction = expanded ? 1 : -1;
		return PanResponder.create({
			onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
				travel > 0 && dy * direction > 8 && Math.abs(dy) > Math.abs(dx),
			onPanResponderGrant: () => {
				position.stopAnimation((value) => {
					start = value;
				});
			},
			onPanResponderMove: (_, { dy }) => {
				position.setValue(Math.min(1, Math.max(0, start - dy / travel)));
			},
			onPanResponderRelease: (_, { dy, vy }) => {
				const changed = dy * direction > Math.min(60, travel * 0.25) || vy * direction > 0.55;
				snap(changed ? !expanded : expanded);
			},
			onPanResponderTerminate: () => snap(expanded)
		});
	}, [expanded, position, snap, travel]);

	const setName = printing.set_name || printing.printed_name || printing.name;
	const tag = printingTag(printing);
	const Chevron = expanded ? ChevronDown : ChevronUp;
	return (
		<SafeAreaView
			edges={['bottom', 'left', 'right']}
			style={[styles.fill, { backgroundColor: colors.background }]}
		>
			<View
				style={styles.viewport}
				onLayout={({ nativeEvent: { layout: next } }) =>
					setLayout({ width: next.width, height: next.height })
				}
			>
				<View
					style={[styles.card, { paddingBottom: handleHeight }]}
					importantForAccessibility={expanded ? 'no-hide-descendants' : 'auto'}
					accessibilityElementsHidden={expanded}
				>
					<PrintingImage
						key={printing.id}
						printing={printing}
						width={layout.width}
						height={layout.height - handleHeight}
					/>
				</View>
				<Animated.View
					accessible={false}
					importantForAccessibility="no-hide-descendants"
					accessibilityElementsHidden
					pointerEvents={expanded ? 'auto' : 'none'}
					style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay, opacity: position }]}
				>
					<Pressable style={styles.fill} accessible={false} onPress={() => snap(false)} />
				</Animated.View>
				<Animated.View
					style={[
						styles.sheet,
						{
							height: sheetHeight,
							backgroundColor: colors.sheet,
							borderColor: colors.border,
							transform: [
								{
									translateY: position.interpolate({ inputRange: [0, 1], outputRange: [travel, 0] })
								}
							]
						}
					]}
				>
					<View
						{...drag.panHandlers}
						onLayout={({ nativeEvent }) => setHandleHeight(nativeEvent.layout.height)}
					>
						<Pressable
							accessibilityRole="button"
							accessibilityLabel={t(expanded ? 'collapsePrintingDetails' : 'expandPrintingDetails')}
							accessibilityValue={{ text: [setName, tag].filter(Boolean).join(' · ') }}
							accessibilityState={{ expanded }}
							onPress={() => snap(!expanded)}
							style={({ pressed }) => [styles.handle, { opacity: pressed ? 0.65 : 1 }]}
						>
							<View style={[styles.grabber, { backgroundColor: colors.muted }]} />
							<View style={styles.handleRow}>
								<Text numberOfLines={1} style={[styles.setName, { color: colors.text }]}>
									{setName}
								</Text>
								{tag ? (
									<Text numberOfLines={1} style={[styles.setTag, { color: colors.muted }]}>
										{tag}
									</Text>
								) : null}
								<Chevron size={18} color={colors.muted} />
							</View>
						</Pressable>
					</View>
					<View
						style={styles.sheetBody}
						pointerEvents={expanded ? 'auto' : 'none'}
						importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
						accessibilityElementsHidden={!expanded}
					>
						<SegmentedControl
							tabs
							label={t('printingDetails')}
							options={sections.map((value) => ({ value, label: t(value) }))}
							selected={section}
							onSelect={setSection}
						/>
						<ScrollView
							key={section}
							style={styles.fill}
							contentContainerStyle={styles.sheetScroll}
							automaticallyAdjustKeyboardInsets
							keyboardDismissMode="on-drag"
							keyboardShouldPersistTaps="handled"
						>
							<InventoryWriteStatus />
							{section === 'inventory' ? (
								<AddPrinting key={printing.id} printing={printing} />
							) : section === 'decks' ? (
								<AddToDeck key={printing.id} printing={printing} />
							) : (
								<Printings
									card={printing}
									select={(next) => {
										select(next);
										snap(false);
									}}
								/>
							)}
						</ScrollView>
					</View>
				</Animated.View>
			</View>
		</SafeAreaView>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	viewport: { flex: 1, overflow: 'hidden' },
	card: { flex: 1, alignItems: 'center', justifyContent: 'center' },
	fallback: { padding: 14 },
	sheet: {
		position: 'absolute',
		left: 0,
		right: 0,
		bottom: 0,
		borderTopLeftRadius: 22,
		borderTopRightRadius: 22,
		borderTopWidth: StyleSheet.hairlineWidth,
		overflow: 'hidden'
	},
	handle: {
		minHeight: 60,
		justifyContent: 'center',
		gap: 7,
		paddingVertical: 8,
		paddingHorizontal: 16
	},
	grabber: { width: 32, height: 4, alignSelf: 'center', borderRadius: 2 },
	handleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	setName: { flex: 1, fontSize: 15, fontWeight: '600' },
	setTag: { maxWidth: '46%', fontSize: 13 },
	sheetBody: { flex: 1, gap: 8, paddingHorizontal: 12 },
	sheetScroll: { gap: 8, paddingBottom: 16 }
});

function PrintingActions({ printing }: { printing?: Card }) {
	const { colors, t } = useApp();
	const router = useRouter();
	const [copied, setCopied] = useState(false);
	const copy = async () => {
		if (!printing) return;
		const text = [printing.printed_name || printing.name, printing.type_line, printing.oracle_text]
			.filter(Boolean)
			.join('\n');
		try {
			if (await setStringAsync(text)) {
				setCopied(true);
				AccessibilityInfo.announceForAccessibility(t('cardTextCopied'));
				return;
			}
		} catch {
			// Present the same feedback if clipboard access fails.
		}
		setCopied(false);
		Alert.alert(t('copyCardTextFailed'));
	};
	return (
		<Row>
			{printing ? (
				<Button
					compact
					label={t('copyCardText')}
					icon={
						copied ? (
							<Check size={21} color={colors.accent} />
						) : (
							<CopyIcon size={21} color={colors.text} />
						)
					}
					onPress={copy}
				/>
			) : null}
			<Button
				compact
				label={t('close')}
				icon={<X size={23} color={colors.text} />}
				onPress={() => {
					if (router.canGoBack()) router.back();
					else router.replace('/');
				}}
			/>
		</Row>
	);
}

export default function PrintingScreen() {
	const { id } = useLocalSearchParams<{ id: string }>();
	const { guestApi, preferences } = useApp();
	const [selection, setSelection] = useState<{ routeId: string; printing: Card }>();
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
	const printing =
		state.status === 'ready'
			? selection?.routeId === id
				? selection.printing
				: state.data
			: undefined;
	return (
		<>
			<Stack.Screen
				options={{
					headerRight: () => <PrintingActions key={printing?.id} printing={printing} />
				}}
			/>
			{printing ? (
				<Printing
					key={id}
					printing={printing}
					select={(next) => setSelection({ routeId: id, printing: next })}
				/>
			) : (
				<Screen scroll>
					{!preferences.origin ? (
						<Gate />
					) : state.status === 'loading' ? (
						<Loading />
					) : state.status === 'error' ? (
						<Problem error={state.error} retry={refresh} />
					) : null}
				</Screen>
			)}
		</>
	);
}
