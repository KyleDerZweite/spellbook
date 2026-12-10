import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from './session';
import { Button, Copy, Panel, Row } from './ui';
import { checkForAppUpdate, type UpdateCheck } from './updates';

export const appVersion = Constants.expoConfig?.version ?? '0.0.0';

const openDownload = (url: string) => void Linking.openURL(url).catch(() => undefined);

/** Checks GitHub Releases once on Android launch and offers a dismissible download prompt. */
export function UpdateBanner() {
	const { colors, t } = useApp();
	const [update, setUpdate] = useState<UpdateCheck>();
	const [dismissed, setDismissed] = useState(false);
	useEffect(() => {
		if (Platform.OS !== 'android') return;
		const controller = new AbortController();
		void checkForAppUpdate(appVersion, controller.signal).then(setUpdate);
		return () => controller.abort();
	}, []);
	if (dismissed || update?.status !== 'available') return null;
	return (
		<SafeAreaView edges={['top']} style={styles.overlay} pointerEvents="box-none">
			<View
				accessibilityRole="alert"
				style={[styles.banner, { backgroundColor: colors.elevated, borderColor: colors.border }]}
			>
				<Copy kind="heading">{`${t('updateAvailable')} (v${update.version})`}</Copy>
				<Row>
					<Button
						tone="primary"
						label={t('update')}
						onPress={() => openDownload(update.downloadUrl)}
					/>
					<Button label={t('later')} onPress={() => setDismissed(true)} />
				</Row>
			</View>
		</SafeAreaView>
	);
}

/** Settings panel with a manual update check and the installed version. */
export function UpdateSettings() {
	const { t } = useApp();
	const [checking, setChecking] = useState(false);
	const [result, setResult] = useState<UpdateCheck>();
	const check = async () => {
		setChecking(true);
		setResult(await checkForAppUpdate(appVersion));
		setChecking(false);
	};
	return (
		<Panel>
			<Copy kind="heading">{t('appUpdates')}</Copy>
			<Copy kind="muted">{`${t('installedVersion')}: v${appVersion}`}</Copy>
			{result?.status === 'up-to-date' && <Copy>{t('upToDate')}</Copy>}
			{result?.status === 'unavailable' && <Copy kind="danger">{t('updateCheckFailed')}</Copy>}
			{result?.status === 'available' ? (
				<>
					<Copy>{`${t('updateAvailable')} (v${result.version})`}</Copy>
					<Button
						tone="primary"
						label={t('downloadUpdate')}
						onPress={() => openDownload(result.downloadUrl)}
					/>
				</>
			) : (
				<Button
					label={t(checking ? 'checkingForUpdates' : 'checkForUpdates')}
					disabled={checking}
					onPress={() => void check()}
				/>
			)}
		</Panel>
	);
}

const styles = StyleSheet.create({
	overlay: { position: 'absolute', top: 0, left: 0, right: 0 },
	banner: {
		margin: 12,
		padding: 14,
		gap: 10,
		borderRadius: 8,
		borderWidth: StyleSheet.hairlineWidth
	}
});
