import { useRouter } from 'expo-router';
import { Camera, ChevronRight, Cpu, QrCode, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useEffect, useState } from 'react';
import { errorMessage } from '../../src/i18n';
import { ListHeader } from '../../src/list-header';
import { useApp } from '../../src/session';
import { normalizeOrigin, type Preferences } from '../../src/settings';
import { Button, Copy, Field, Panel, Screen, SegmentedControl } from '../../src/ui';

function SettingsAction({
	icon: Icon,
	label,
	onPress
}: {
	icon: LucideIcon;
	label: string;
	onPress: () => void;
}) {
	const { colors } = useApp();
	return (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={label}
			onPress={onPress}
			style={({ pressed }) => [styles.action, { opacity: pressed ? 0.62 : 1 }]}
		>
			<Icon size={20} color={colors.text} />
			<View style={styles.actionLabel}>
				<Copy>{label}</Copy>
			</View>
			<ChevronRight size={17} color={colors.muted} />
		</Pressable>
	);
}

export default function SettingsScreen() {
	const {
		preferences,
		colors,
		session,
		suspended,
		checkingSession,
		checkSession,
		notice,
		t,
		updatePreferences,
		signOut
	} = useApp();
	const [draft, setDraft] = useState(preferences.origin);
	const [invalid, setInvalid] = useState(false);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<unknown>();
	const router = useRouter();
	useEffect(() => {
		setDraft(preferences.origin);
	}, [preferences.origin]);

	const save = async (changes: Partial<Preferences>) => {
		setError(undefined);
		try {
			await updatePreferences(changes);
		} catch (failure) {
			setError(failure);
		}
	};
	const logout = async () => {
		setPending(true);
		setError(undefined);
		try {
			await signOut();
		} catch (failure) {
			setError(failure);
		} finally {
			setPending(false);
		}
	};

	return (
		<Screen inset scroll>
			<ListHeader
				title={t('settings')}
				search={{ label: t('searchCards'), onPress: () => router.navigate('/') }}
				filter={{
					label: t('catalogFilters'),
					onPress: () =>
						router.navigate({ pathname: '/', params: { openFilters: String(Date.now()) } })
				}}
			/>
			{notice ? <Copy kind="muted">{t(notice)}</Copy> : null}
			{error ? <Copy kind="danger">{errorMessage(t, error)}</Copy> : null}
			<Panel>
				<Copy kind="heading">{t('account')}</Copy>
				{session ? (
					<>
						<Copy>{session.user.username}</Copy>
						<Copy kind="muted">{t(session.device ? 'linkedDevice' : 'passwordSession')}</Copy>
						<Copy kind="muted">
							{t('expires')} {new Date(session.expiresAt).toLocaleString(preferences.language)}
						</Copy>
					</>
				) : suspended ? (
					<>
						<Copy>{t('sessionNeedsCheck')}</Copy>
						<Button
							label={t(checkingSession ? 'loading' : 'retry')}
							disabled={checkingSession}
							onPress={() => void checkSession()}
						/>
					</>
				) : (
					<>
						<Copy kind="muted">{t('signedOut')}</Copy>
						<Button
							tone="primary"
							label={t('signIn')}
							disabled={pending || !preferences.origin}
							onPress={() => router.push('/sign-in')}
						/>
					</>
				)}
				{(session || suspended) && (
					<Button
						tone="danger"
						label={t('signOut')}
						disabled={pending}
						onPress={() => void logout()}
					/>
				)}
			</Panel>
			<Panel>
				<Copy kind="heading">{t('server')}</Copy>
				{session || suspended ? (
					<Copy>{preferences.origin}</Copy>
				) : (
					<Field
						label={t('serverUrl')}
						autoCapitalize="none"
						autoCorrect={false}
						keyboardType="url"
						value={draft}
						onChangeText={(value) => {
							setDraft(value);
							setInvalid(false);
						}}
					/>
				)}
				<Copy kind="muted">
					{t(session || suspended ? 'switchServer' : __DEV__ ? 'localServerHint' : 'serverHint')}
				</Copy>
				{invalid ? <Copy kind="danger">{t('invalidServer')}</Copy> : null}
				{!session && !suspended && (
					<Button
						label={t('save')}
						disabled={pending || draft === preferences.origin}
						onPress={() => {
							const origin = normalizeOrigin(draft);
							setInvalid(!origin);
							if (origin) void save({ origin });
						}}
					/>
				)}
			</Panel>
			{session && (
				<Panel style={styles.actions}>
					<SettingsAction
						icon={Cpu}
						label={t('cardstation')}
						onPress={() => router.push('/cardstation')}
					/>
					<View style={[styles.separator, { backgroundColor: colors.border }]} />
					<SettingsAction icon={Camera} label={t('scan')} onPress={() => router.push('/scan')} />
					{!session.readOnlyDemo && !session.device && (
						<>
							<View style={[styles.separator, { backgroundColor: colors.border }]} />
							<SettingsAction
								icon={QrCode}
								label={t('approveQr')}
								onPress={() => router.push('/approve-qr')}
							/>
						</>
					)}
				</Panel>
			)}
			<Panel>
				<Copy kind="heading">{t('appearance')}</Copy>
				<Copy kind="muted">{t('theme')}</Copy>
				<SegmentedControl
					label={t('theme')}
					options={(['system', 'light', 'dark'] as const).map((value) => ({
						value,
						label: t(value)
					}))}
					selected={preferences.theme}
					onSelect={(theme) => void save({ theme })}
				/>
				<Copy kind="muted">{t('language')}</Copy>
				<SegmentedControl
					label={t('language')}
					options={(['en', 'de'] as const).map((value) => ({ value, label: t(value) }))}
					selected={preferences.language}
					onSelect={(language) => void save({ language })}
				/>
			</Panel>
		</Screen>
	);
}

const styles = StyleSheet.create({
	actions: { gap: 0, paddingVertical: 0 },
	action: {
		flexDirection: 'row',
		alignItems: 'center',
		minHeight: 54,
		gap: 12,
		paddingVertical: 8
	},
	actionLabel: { flex: 1 },
	separator: { height: StyleSheet.hairlineWidth, marginLeft: 32 }
});
