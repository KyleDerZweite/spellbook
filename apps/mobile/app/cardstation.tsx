import { Stack, useRouter } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { QrCode } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
	CARDSTATION_REFRESH_MS,
	SORT_RULE_PRESETS,
	activePreset,
	commandFailure,
	commandOutcome,
	controlsBlocked,
	deviceLabel,
	normalizeSlots,
	slotOffset,
	type CardstationCommand,
	type CardstationDevice,
	type CommandOutcome,
	type SortRulePreset
} from '../src/cardstation';
import { errorMessage } from '../src/i18n';
import { useResource } from '../src/resource';
import { useApp } from '../src/session';
import { Button, Copy, Loading, Panel, Problem, Row, Screen, SegmentedControl } from '../src/ui';

const RING = 300;
const TILE = 78;
const RADIUS = (RING - TILE) / 2;

/** Live state and remote controls for the account's linked Cardstations. */
export default function CardstationScreen() {
	const { api, session, colors, t } = useApp();
	const router = useRouter();
	const focused = useIsFocused();
	const canPair = !!session && !session.readOnlyDemo && !session.device;
	const pair = useCallback(() => router.push('/approve-qr'), [router]);

	const load = useCallback(
		(signal: AbortSignal) => api('get', '/api/v1/mtg/cardstation/devices', { signal }),
		[api]
	);
	const { state, refresh } = useResource(load);
	const devices = state.status === 'ready' ? state.data.devices : [];
	const [selectedId, setSelectedId] = useState<string>();
	const listed = devices.find((item) => item.deviceId === selectedId) ?? devices[0];
	const [live, setLive] = useState<CardstationDevice>();
	const device = live?.deviceId === listed?.deviceId ? live : listed;
	const deviceId = listed?.deviceId;

	const [tick, setTick] = useState(0);
	const [pollFailed, setPollFailed] = useState(false);
	useEffect(() => {
		setPollFailed(false);
		if (!focused || !deviceId) return;
		const controller = new AbortController();
		let timer: ReturnType<typeof setTimeout> | undefined;
		const poll = async () => {
			try {
				const summary = await api('get', '/api/v1/mtg/cardstation/devices/{deviceId}/state', {
					path: { deviceId },
					signal: controller.signal
				});
				if (controller.signal.aborted) return;
				setLive(summary);
				setPollFailed(false);
			} catch {
				if (!controller.signal.aborted) setPollFailed(true);
			}
			if (!controller.signal.aborted) {
				timer = setTimeout(() => void poll(), CARDSTATION_REFRESH_MS);
			}
		};
		void poll();
		return () => {
			if (timer) clearTimeout(timer);
			controller.abort();
		};
	}, [api, deviceId, focused, tick]);

	const [pending, setPending] = useState(false);
	const [outcome, setOutcome] = useState<CommandOutcome>();
	const commandSeq = useRef(0);
	useEffect(() => {
		commandSeq.current += 1;
		setPending(false);
		setOutcome(undefined);
	}, [deviceId]);
	const send = async (command: CardstationCommand) => {
		if (!deviceId) return;
		const seq = ++commandSeq.current;
		const targetId = deviceId;
		setPending(true);
		setOutcome(undefined);
		try {
			const result = await api('post', '/api/v1/mtg/cardstation/devices/{deviceId}/commands', {
				path: { deviceId: targetId },
				body: command
			});
			if (seq === commandSeq.current) setOutcome(commandOutcome(result));
		} catch (error) {
			if (seq === commandSeq.current) setOutcome(commandFailure(error));
		} finally {
			if (seq === commandSeq.current) {
				setPending(false);
				setTick((value) => value + 1);
			}
		}
	};

	const header = canPair ? (
		<Button
			compact
			label={t('pairCardstation')}
			icon={<QrCode size={20} color={colors.text} />}
			onPress={pair}
		/>
	) : null;

	return (
		<Screen>
			<Stack.Screen options={{ headerRight: () => header }} />
			<ScrollView
				contentContainerStyle={styles.content}
				refreshControl={
					<RefreshControl
						refreshing={state.status === 'loading'}
						onRefresh={() => {
							refresh();
							setTick((value) => value + 1);
						}}
					/>
				}
			>
				<Copy kind="muted">{t('cardstationHelp')}</Copy>
				{state.status === 'error' ? (
					<Problem error={state.error} retry={refresh} />
				) : state.status === 'loading' && !device ? (
					<Loading />
				) : !device ? (
					<Panel>
						<Copy>{t('noCardstation')}</Copy>
						{canPair ? (
							<Button tone="primary" label={t('pairCardstation')} onPress={pair} />
						) : (
							<Copy kind="muted">{t('pairOwnerOnly')}</Copy>
						)}
					</Panel>
				) : (
					<>
						{devices.length > 1 && (
							<SegmentedControl
								label={t('cardstation')}
								options={devices.map((item) => ({
									value: item.deviceId,
									label: deviceLabel(item)
								}))}
								selected={device.deviceId}
								onSelect={setSelectedId}
							/>
						)}
						<DeviceStatus device={device} />
						{device.snapshot && <SlotRing device={device} />}
						<Controls
							device={device}
							pending={pending}
							stale={pollFailed}
							readOnly={!!session?.readOnlyDemo}
							outcome={outcome}
							send={send}
						/>
					</>
				)}
			</ScrollView>
		</Screen>
	);
}

function Badge({ label, tone }: { label: string; tone: 'accent' | 'muted' | 'danger' }) {
	const { colors } = useApp();
	return (
		<View style={[styles.badge, { borderColor: colors[tone] }]}>
			<Text style={[styles.badgeLabel, { color: colors[tone] }]}>{label}</Text>
		</View>
	);
}

function DeviceStatus({ device }: { device: CardstationDevice }) {
	const { t, preferences } = useApp();
	const snapshot = device.snapshot;
	const job = snapshot?.job;
	const online = device.connectionState === 'online';
	return (
		<Panel>
			<Copy kind="heading">{deviceLabel(device)}</Copy>
			<Row>
				<Badge
					label={t(online ? 'cardstationOnline' : 'cardstationOffline')}
					tone={online ? 'accent' : 'danger'}
				/>
				{snapshot?.simulation && <Badge label={t('simulation')} tone="muted" />}
			</Row>
			{snapshot ? (
				<>
					<Copy kind="muted">
						{t('phase')}: {snapshot.phase} · {t('position')}:{' '}
						{t(snapshot.positionKnown ? 'positionKnown' : 'positionUnknown')}
					</Copy>
					<Copy kind="muted">
						{t('job')}:{' '}
						{job
							? `${t(`job_${job.status}`)} · ${t('processed')}: ${job.processedCount}`
							: t('jobNone')}
						{job?.ruleName ? ` · ${job.ruleName}` : ''}
					</Copy>
					{job?.error ? <Copy kind="danger">{job.error}</Copy> : null}
				</>
			) : (
				<Copy kind="muted">{t('noSnapshot')}</Copy>
			)}
			<Copy kind="muted">
				{t('lastSeen')}: {new Date(device.lastSeenAt).toLocaleString(preferences.language)}
			</Copy>
		</Panel>
	);
}

function SlotRing({ device }: { device: CardstationDevice }) {
	const { colors, t } = useApp();
	return (
		<Panel>
			<Copy kind="heading">{t('slots')}</Copy>
			<View style={styles.ring} accessibilityRole="list">
				<View
					style={[styles.hub, { backgroundColor: colors.elevated, borderColor: colors.border }]}
				>
					<Text style={[styles.hubLabel, { color: colors.muted }]} numberOfLines={2}>
						{device.snapshot?.activeRule?.name ?? t('cardstation')}
					</Text>
				</View>
				{normalizeSlots(device.snapshot?.slots).map(({ slot, report }) => {
					const { x, y } = slotOffset(slot, RADIUS);
					const box = report?.boxName ?? t('unlinkedBox');
					const flags = [
						report && !report.available ? t('unavailable') : null,
						report?.stale ? t('stale') : null
					].filter(Boolean);
					const faded = !report || !report.available || report.stale;
					return (
						<View
							key={slot}
							accessible
							accessibilityLabel={[
								`${t('slot')} ${slot}`,
								report?.label,
								box,
								report ? `${report.cardCount} ${t('cardsShort')}` : null,
								...flags
							]
								.filter(Boolean)
								.join(', ')}
							style={[
								styles.tile,
								{
									left: RING / 2 + x - TILE / 2,
									top: RING / 2 + y - TILE / 2,
									backgroundColor: colors.surface,
									borderColor: report?.stale ? colors.danger : colors.border,
									opacity: faded ? 0.6 : 1
								}
							]}
						>
							<Text style={[styles.tileNumber, { color: colors.text }]}>{slot}</Text>
							<Text style={[styles.tileText, { color: colors.text }]} numberOfLines={1}>
								{report?.label || '-'}
							</Text>
							<Text style={[styles.tileText, { color: colors.muted }]} numberOfLines={1}>
								{box}
							</Text>
							<Text style={[styles.tileText, { color: colors.muted }]} numberOfLines={1}>
								{report ? `${report.cardCount} ${t('cardsShort')}` : ''}
								{flags.length ? ` · ${flags.join(', ')}` : ''}
							</Text>
						</View>
					);
				})}
			</View>
		</Panel>
	);
}

function Controls({
	device,
	pending,
	stale,
	readOnly,
	outcome,
	send
}: {
	device: CardstationDevice;
	pending: boolean;
	stale: boolean;
	readOnly: boolean;
	outcome: CommandOutcome | undefined;
	send: (command: CardstationCommand) => Promise<void>;
}) {
	const { t } = useApp();
	const blocked = controlsBlocked(device, pending, { stale, readOnly });
	const disabled = !!blocked;
	const preset = activePreset(device.snapshot?.activeRule);
	return (
		<Panel>
			<Copy kind="heading">{t('controls')}</Copy>
			<View style={styles.buttons}>
				{(['start', 'pause', 'stop'] as const).map((type) => (
					<View key={type} style={styles.fill}>
						<Button
							label={t(type)}
							tone={type === 'start' ? 'primary' : type === 'stop' ? 'danger' : 'secondary'}
							disabled={disabled}
							onPress={() => void send({ type })}
						/>
					</View>
				))}
			</View>
			<Copy kind="muted">{t('sortRule')}</Copy>
			<SegmentedControl<SortRulePreset | ''>
				label={t('sortRule')}
				options={[
					{ value: 'color', label: t('sortRuleColor') },
					{ value: 'rarity', label: t('sortRuleRarity') }
				]}
				selected={preset ?? ''}
				disabled={disabled}
				onSelect={(key) => {
					if (key) void send({ type: 'set_sort_rule', rule: SORT_RULE_PRESETS[key] });
				}}
			/>
			<Copy kind="muted">{t('sortRuleFallback')}</Copy>
			{blocked === 'readOnly' ? (
				<Copy kind="muted">{t('controlsReadOnly')}</Copy>
			) : blocked === 'stale' ? (
				<Copy kind="muted">{t('controlsStale')}</Copy>
			) : blocked === 'offline' ? (
				<Copy kind="muted">{t('controlsOffline')}</Copy>
			) : blocked === 'disabled' ? (
				<Copy kind="muted">{t('controlsDisabled')}</Copy>
			) : blocked === 'pending' ? (
				<Copy kind="muted">{t('sending')}</Copy>
			) : null}
			{outcome && <Outcome outcome={outcome} />}
		</Panel>
	);
}

function Outcome({ outcome }: { outcome: CommandOutcome }) {
	const { t } = useApp();
	switch (outcome.kind) {
		case 'accepted':
			return <Copy kind="accent">{t('commandAccepted')}</Copy>;
		case 'rejected':
			return (
				<Copy kind="danger">
					{t('commandRejected')}
					{outcome.reason ? `: ${outcome.reason}` : '.'}
				</Copy>
			);
		case 'offline':
			return <Copy kind="danger">{t('deviceOffline')}</Copy>;
		case 'timeout':
			return <Copy kind="danger">{t('commandTimeout')}</Copy>;
		case 'error':
			return <Copy kind="danger">{errorMessage(t, outcome.error)}</Copy>;
	}
}

const styles = StyleSheet.create({
	content: { gap: 12, paddingBottom: 16 },
	fill: { flex: 1 },
	badge: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 9, paddingVertical: 2 },
	badgeLabel: { fontSize: 13, fontWeight: '600' },
	ring: { width: RING, height: RING, alignSelf: 'center' },
	hub: {
		position: 'absolute',
		left: RING / 2 - 50,
		top: RING / 2 - 50,
		width: 100,
		height: 100,
		borderRadius: 50,
		borderWidth: 1,
		alignItems: 'center',
		justifyContent: 'center',
		padding: 8
	},
	hubLabel: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
	tile: {
		position: 'absolute',
		width: TILE,
		height: TILE,
		borderRadius: TILE / 2,
		borderWidth: 1,
		alignItems: 'center',
		justifyContent: 'center',
		paddingHorizontal: 6
	},
	tileNumber: { fontSize: 15, fontWeight: '700' },
	tileText: { fontSize: 10, textAlign: 'center' },
	buttons: { flexDirection: 'row', gap: 8 }
});
