import Constants from 'expo-constants';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from './session';
import { Button, Copy, Panel, Row } from './ui';
import { canInstallUpdateInApp, installUpdateApk } from './update-install';
import { checkForAppUpdate, type AvailableUpdate, type UpdateCheck } from './updates';

export const appVersion = Constants.expoConfig?.version ?? '0.0.0';

const openDownload = (url: string) => void Linking.openURL(url).catch(() => undefined);

type InstallPhase =
	| { kind: 'idle' }
	| { kind: 'downloading'; percent: number | null }
	| { kind: 'opening' }
	| { kind: 'opened' }
	| { kind: 'error' };

function useUpdateInstaller() {
	const [phase, setPhase] = useState<InstallPhase>({ kind: 'idle' });
	const active = useRef<AbortController | undefined>(undefined);
	useEffect(() => () => active.current?.abort(), []);
	const reset = useCallback(() => setPhase({ kind: 'idle' }), []);
	const install = useCallback(async (update: AvailableUpdate) => {
		if (!canInstallUpdateInApp(update.downloadUrl)) {
			openDownload(update.downloadUrl);
			return;
		}
		active.current?.abort();
		const controller = new AbortController();
		active.current = controller;
		setPhase({ kind: 'downloading', percent: null });
		try {
			await installUpdateApk(update.downloadUrl, {
				signal: controller.signal,
				onProgress: (percent) => {
					if (!controller.signal.aborted) setPhase({ kind: 'downloading', percent });
				},
				onReady: () => {
					if (!controller.signal.aborted) setPhase({ kind: 'opening' });
				}
			});
			if (!controller.signal.aborted) setPhase({ kind: 'opened' });
		} catch {
			if (!controller.signal.aborted) setPhase({ kind: 'error' });
		} finally {
			if (active.current === controller) active.current = undefined;
		}
	}, []);
	return { phase, install, reset, openDownload };
}

function InstallStatus({ phase }: { phase: InstallPhase }) {
	const { t } = useApp();
	if (phase.kind === 'downloading')
		return (
			<Copy kind="muted">
				{phase.percent === null
					? t('downloadingUpdate')
					: t('downloadingUpdatePercent').replace('{percent}', String(phase.percent))}
			</Copy>
		);
	if (phase.kind === 'opening') return <Copy kind="muted">{t('openingInstaller')}</Copy>;
	if (phase.kind === 'opened') return <Copy kind="accent">{t('updateInstallerOpened')}</Copy>;
	if (phase.kind === 'error')
		return (
			<>
				<Copy kind="danger">{t('updateInstallFailed')}</Copy>
				<Copy kind="muted">{t('updateInstallHint')}</Copy>
			</>
		);
	return null;
}

/** Checks GitHub Releases once on Android launch and offers a dismissible install prompt. */
export function UpdateBanner() {
	const { colors, t } = useApp();
	const [update, setUpdate] = useState<UpdateCheck>();
	const [dismissed, setDismissed] = useState(false);
	const { phase, install, openDownload: openBrowser } = useUpdateInstaller();
	useEffect(() => {
		if (Platform.OS !== 'android') return;
		const controller = new AbortController();
		void checkForAppUpdate(appVersion, controller.signal).then(setUpdate);
		return () => controller.abort();
	}, []);
	if (dismissed || update?.status !== 'available') return null;
	const busy = phase.kind === 'downloading' || phase.kind === 'opening';
	const inApp = canInstallUpdateInApp(update.downloadUrl);
	return (
		<SafeAreaView edges={['top']} style={styles.overlay} pointerEvents="box-none">
			<View
				accessibilityRole="alert"
				style={[styles.banner, { backgroundColor: colors.elevated, borderColor: colors.border }]}
			>
				<Copy kind="heading">{`${t('updateAvailable')} (v${update.version})`}</Copy>
				<InstallStatus phase={phase} />
				<Row>
					{phase.kind !== 'opened' && !busy && (
						<Button
							tone="primary"
							label={t(phase.kind === 'error' ? 'retry' : inApp ? 'installUpdate' : 'update')}
							onPress={() => void install(update)}
						/>
					)}
					{phase.kind !== 'opened' && (
						<Button label={t('later')} onPress={() => setDismissed(true)} />
					)}
					{phase.kind === 'error' && (
						<Button label={t('openDownloadPage')} onPress={() => openBrowser(update.releaseUrl)} />
					)}
					{phase.kind === 'opened' && (
						<Button label={t('close')} onPress={() => setDismissed(true)} />
					)}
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
	const { phase, install, reset, openDownload: openBrowser } = useUpdateInstaller();
	const check = async () => {
		setChecking(true);
		reset();
		setResult(await checkForAppUpdate(appVersion));
		setChecking(false);
	};
	const busy = phase.kind === 'downloading' || phase.kind === 'opening';
	return (
		<Panel>
			<Copy kind="heading">{t('appUpdates')}</Copy>
			<Copy kind="muted">{`${t('installedVersion')}: v${appVersion}`}</Copy>
			{result?.status === 'up-to-date' && <Copy>{t('upToDate')}</Copy>}
			{result?.status === 'unavailable' && <Copy kind="danger">{t('updateCheckFailed')}</Copy>}
			{result?.status === 'available' ? (
				<>
					<Copy>{`${t('updateAvailable')} (v${result.version})`}</Copy>
					<InstallStatus phase={phase} />
					{phase.kind !== 'opened' && (
						<Row>
							{!busy && (
								<Button
									tone="primary"
									label={t(
										phase.kind === 'error'
											? 'retry'
											: canInstallUpdateInApp(result.downloadUrl)
												? 'installUpdate'
												: 'downloadUpdate'
									)}
									onPress={() => void install(result)}
								/>
							)}
							{phase.kind === 'error' && (
								<Button
									label={t('openDownloadPage')}
									onPress={() => openBrowser(result.releaseUrl)}
								/>
							)}
						</Row>
					)}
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
