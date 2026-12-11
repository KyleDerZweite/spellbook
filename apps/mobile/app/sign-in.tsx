import Constants from 'expo-constants';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { createApi, HttpError, InvalidResponse, type Api } from '../src/api';
import { errorMessage, type Message } from '../src/i18n';
import { formatQrDisplayCode, parseMobileLink } from '../src/qr-code';
import { ServerSettings } from '../src/server-settings';
import { useApp } from '../src/session';
import { normalizeOrigin } from '../src/settings';
import { Button, Copy, Field, Loading, Panel, Screen } from '../src/ui';

type Challenge = {
	api: Api;
	origin?: string;
	code: string;
	requesterSecret: string;
	expiresAt: string;
	interval: number;
	displayCode: string;
	/** Approval page to show as a QR code; a claimed mobile link has none. */
	url?: string;
};
type Mode = 'password' | 'qr' | 'link';
type Extra = 'none' | 'scan' | 'selfHosted';

/** The phone's name for the owner's approval prompt, within the API's device name rules. */
function phoneName() {
	const name = Constants.deviceName?.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').trim() ?? '';
	let truncated = '';
	for (const char of name) {
		if (truncated.length + char.length > 64) break;
		truncated += char;
	}
	return truncated.trim() || 'Spellbook Mobile';
}

export default function SignInScreen() {
	const { guestApi, preferences, hasServerOverride, t, activate, updatePreferences } = useApp();
	const [permission, requestPermission] = useCameraPermissions();
	const [extra, setExtra] = useState<Extra>(hasServerOverride ? 'selfHosted' : 'none');
	const scanned = useRef(false);
	const operation = useRef<AbortController | null>(null);
	useEffect(() => () => operation.current?.abort(), []);

	const [mode, setMode] = useState<Mode>('password');
	const [username, setUsername] = useState('');
	const [password, setPassword] = useState('');
	const [challenge, setChallenge] = useState<Challenge>();
	const [message, setMessage] = useState<Message>();
	const [error, setError] = useState<unknown>();
	const [busy, setBusy] = useState(false);
	const [changingServer, setChangingServer] = useState(false);
	const pending = busy || changingServer || mode === 'link';

	const changeMode = (value: Mode) => {
		operation.current?.abort();
		operation.current = null;
		setBusy(false);
		setMode(value);
		setPassword('');
		setChallenge(undefined);
		setMessage(undefined);
		setError(undefined);
	};

	const saveServer = async (origin: string) => {
		changeMode(mode);
		setChangingServer(true);
		try {
			await updatePreferences({ origin });
		} finally {
			setChangingServer(false);
		}
	};

	const toggleExtra = (value: Extra) => {
		scanned.current = false;
		setMessage(undefined);
		setExtra(extra === value ? 'none' : value);
	};

	/** Claims a scanned mobile link; any other Spellbook URL only selects its server. */
	const onScan = ({ data }: BarcodeScanningResult) => {
		if (scanned.current) return;
		scanned.current = true;
		const link = parseMobileLink(data);
		let origin: string | null = null;
		try {
			origin = normalizeOrigin(new URL(data).origin);
		} catch {
			origin = null;
		}
		if (!origin) {
			setMessage('qrUnsupported');
			setTimeout(() => (scanned.current = false), 1500);
			return;
		}
		setExtra('none');
		void saveServer(origin)
			.then(() => (link ? claimLink(link) : setMessage('qrServerApplied')))
			.catch(setError);
	};

	const authenticate = async () => {
		if (operation.current) return;
		const controller = new AbortController();
		operation.current = controller;
		const { signal } = controller;
		setBusy(true);
		setError(undefined);
		setMessage(undefined);
		try {
			const result = await guestApi('post', '/api/v1/auth/login', {
				body: { username, password },
				signal
			});
			await activate(result.token, signal);
		} catch (failure) {
			if (!signal.aborted) {
				if (failure instanceof HttpError && failure.status === 401)
					setMessage('invalidCredentials');
				else setError(failure);
			}
		} finally {
			if (operation.current === controller) {
				operation.current = null;
				setBusy(false);
			}
		}
	};

	/** Shows the challenge, then polls until the owner decides and signs this phone in. */
	const runQr = async (open: (signal: AbortSignal) => Promise<Challenge>) => {
		if (operation.current) return;
		const controller = new AbortController();
		operation.current = controller;
		const { signal } = controller;
		setBusy(true);
		setChallenge(undefined);
		setMessage(undefined);
		setError(undefined);

		const finish = () => {
			if (operation.current === controller) {
				operation.current = null;
				setBusy(false);
				setChallenge(undefined);
				setMode((current) => (current === 'link' ? 'password' : current));
			}
		};

		try {
			const request = await open(signal);
			if (signal.aborted) return;
			setChallenge(request);
			setBusy(false);

			const schedule = () => {
				const timer = setTimeout(() => {
					signal.removeEventListener('abort', cancel);
					if (!signal.aborted) void poll();
				}, request.interval * 1000);
				const cancel = () => clearTimeout(timer);
				signal.addEventListener('abort', cancel, { once: true });
			};
			const poll = async () => {
				try {
					if (Date.parse(request.expiresAt) <= Date.now()) {
						setMessage('qrEnded');
						finish();
						return;
					}
					const result = await request.api('post', '/api/v1/auth/qr/token', {
						body: { code: request.code, requesterSecret: request.requesterSecret },
						signal
					});
					if (signal.aborted) return;
					if (result.status === 'pending') {
						schedule();
						return;
					}
					if (result.status === 'authenticated' && result.token) {
						setBusy(true);
						await activate(result.token, signal, request.origin);
					} else {
						setMessage('qrEnded');
					}
					finish();
				} catch {
					if (!signal.aborted) {
						setMessage('qrInterrupted');
						finish();
					}
				}
			};
			schedule();
		} catch (failure) {
			if (!signal.aborted) {
				if (failure instanceof HttpError && failure.status === 404) setMessage('qrEnded');
				else setError(failure);
				finish();
			}
		}
	};

	const startQr = () =>
		runQr(async (signal) => {
			const request = await guestApi('post', '/api/v1/auth/qr/requests', {
				body: { kind: 'device', deviceName: phoneName(), deviceType: 'other' },
				signal
			});
			const { code, requesterSecret, expiresAt, interval } = request;
			const origin = normalizeOrigin(new URL(request.verificationUri).origin);
			if (!requesterSecret || !origin) throw new InvalidResponse();
			return {
				api: guestApi,
				code,
				requesterSecret,
				expiresAt,
				interval,
				displayCode: formatQrDisplayCode(code),
				url: `${origin}/auth/approve?code=${encodeURIComponent(code)}`
			};
		});

	const claimLink = ({ origin, code }: { origin: string; code: string }) => {
		changeMode('link');
		// guestApi still targets the server selected before the scan.
		const api = createApi(origin);
		return runQr(async (signal) => {
			const { comparisonCode, ...claim } = await api('post', '/api/v1/auth/qr/links/claim', {
				body: { code, deviceName: phoneName(), deviceType: 'other' },
				signal
			});
			return { ...claim, api, origin, code, displayCode: comparisonCode };
		});
	};

	return (
		<Screen scroll>
			<Copy kind="title">{t(mode === 'password' ? 'signIn' : 'linkDevice')}</Copy>
			{hasServerOverride ? <Copy kind="muted">{preferences.origin}</Copy> : null}
			{message ? <Copy kind="danger">{t(message)}</Copy> : null}
			{error ? <Copy kind="danger">{errorMessage(t, error)}</Copy> : null}
			{mode === 'password' ? (
				<>
					<Field
						label={t('username')}
						autoCapitalize="none"
						autoCorrect={false}
						autoComplete="username"
						value={username}
						onChangeText={setUsername}
					/>
					<Field
						label={t('password')}
						secureTextEntry
						autoComplete="current-password"
						value={password}
						onChangeText={setPassword}
					/>
					<Button
						tone="primary"
						label={t('signIn')}
						disabled={pending || !preferences.origin || !username.trim() || !password}
						onPress={() => void authenticate()}
					/>
					<Button label={t('useQr')} disabled={pending} onPress={() => changeMode('qr')} />
				</>
			) : (
				<>
					{mode === 'qr' ? <Copy>{t('qrHelp')}</Copy> : null}
					{challenge ? (
						<Panel style={{ alignItems: 'center' }}>
							{challenge.url ? (
								<View
									accessible
									accessibilityLabel={t('qrCode')}
									style={{ backgroundColor: '#fff', padding: 14, borderRadius: 8 }}
								>
									<QRCode value={challenge.url} size={192} />
								</View>
							) : null}
							<Copy kind="heading">{challenge.displayCode}</Copy>
							<Copy kind="muted">{t(challenge.url ? 'waiting' : 'waitingOnWeb')}</Copy>
							{challenge.url ? (
								<Button
									label={t('openApproval')}
									disabled={pending}
									onPress={() => {
										void Linking.openURL(challenge.url!).catch(setError);
									}}
								/>
							) : null}
						</Panel>
					) : mode === 'qr' ? (
						<Button
							tone="primary"
							label={t('linkDevice')}
							disabled={pending || !preferences.origin}
							onPress={() => void startQr()}
						/>
					) : null}
					<Button
						label={t(mode === 'link' ? 'cancel' : 'passwordLogin')}
						disabled={pending && mode !== 'link'}
						onPress={() => changeMode('password')}
					/>
				</>
			)}
			{busy ? <Loading /> : null}
			<Button
				label={t('scanQr')}
				disabled={pending}
				onPress={() => {
					toggleExtra('scan');
					if (!permission?.granted) void requestPermission();
				}}
			/>
			{extra === 'scan' ? (
				permission?.granted ? (
					<CameraView
						accessibilityLabel={t('qrScanner')}
						style={{ height: 300, width: '100%', borderRadius: 12, overflow: 'hidden' }}
						barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
						onBarcodeScanned={onScan}
					/>
				) : (
					<Copy kind="muted">{t('qrServerCameraPermission')}</Copy>
				)
			) : null}
			<Button
				label={t('selfHosted')}
				disabled={pending}
				onPress={() => toggleExtra('selfHosted')}
			/>
			{extra === 'selfHosted' ? <ServerSettings disabled={pending} onSave={saveServer} /> : null}
		</Screen>
	);
}
