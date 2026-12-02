import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, Switch, Text, View } from 'react-native';
import { HttpError, type Schema } from '../src/api';
import { errorMessage, type Message } from '../src/i18n';
import { formatQrDisplayCode, parseQrAuthorizationInput } from '../src/qr-code';
import { useApp } from '../src/session';
import { Button, Copy, Field, Loading, Panel, Row, Screen } from '../src/ui';

type Request = Schema<'QrRequestInfo'>;

/** Reviews a QR sign-in request before an explicit decision. Scanning never approves on its own. */
export default function ApproveQrScreen() {
	const { api, session, preferences, colors, t } = useApp();
	const router = useRouter();
	const [permission, requestPermission, getPermission] = useCameraPermissions();
	const [input, setInput] = useState('');
	const [code, setCode] = useState<string>();
	const [request, setRequest] = useState<Request>();
	const [confirmed, setConfirmed] = useState(false);
	const [busy, setBusy] = useState(false);
	const [status, setStatus] = useState<Message>();
	const [error, setError] = useState<unknown>();
	const scanned = useRef(false);
	const retry = useRef<ReturnType<typeof setTimeout>>(undefined);

	useEffect(() => () => clearTimeout(retry.current), []);

	useEffect(() => {
		const sub = AppState.addEventListener('change', (next) => {
			if (next === 'active') void getPermission();
		});
		return () => sub.remove();
	}, [getPermission]);

	useEffect(() => {
		if (!code) return;
		const controller = new AbortController();
		setBusy(true);
		api('get', '/api/v1/auth/qr/requests/{code}', {
			path: { code },
			signal: controller.signal
		})
			.then(setRequest)
			.catch((failure: unknown) => {
				if (controller.signal.aborted) return;
				if (failure instanceof HttpError && failure.status === 404) setStatus('qrNotFound');
				else setError(failure);
			})
			.finally(() => {
				if (!controller.signal.aborted) setBusy(false);
			});
		return () => controller.abort();
	}, [api, code]);

	if (session?.device || session?.readOnlyDemo)
		return (
			<Screen inset scroll>
				<Panel>
					<Copy kind="heading">{t('approveQr')}</Copy>
					<Copy>{t(session.readOnlyDemo ? 'demoReadOnly' : 'qrOwnerOnly')}</Copy>
				</Panel>
			</Screen>
		);

	const reset = () => {
		clearTimeout(retry.current);
		scanned.current = false;
		setInput('');
		setCode(undefined);
		setRequest(undefined);
		setConfirmed(false);
		setStatus(undefined);
		setError(undefined);
	};
	const submit = (value: string) => {
		const parsed = parseQrAuthorizationInput(value, preferences.origin);
		setError(undefined);
		setStatus(parsed ? undefined : 'qrInvalidCode');
		if (parsed) setCode(parsed);
		return !!parsed;
	};
	const onScan = ({ data }: BarcodeScanningResult) => {
		if (scanned.current || code) return;
		scanned.current = true;
		if (!submit(data)) retry.current = setTimeout(() => (scanned.current = false), 2000);
	};
	const decide = async (decision: 'approve' | 'deny') => {
		if (!request || busy) return;
		setBusy(true);
		setError(undefined);
		setStatus(undefined);
		try {
			setRequest(
				await api('post', '/api/v1/auth/qr/requests/{code}/decision', {
					path: { code: request.code },
					body: decision === 'approve' ? { decision, confirmed } : { decision }
				})
			);
		} catch (failure) {
			if (failure instanceof HttpError && (failure.status === 409 || failure.status === 404))
				setStatus(failure.status === 409 ? 'qrConflict' : 'qrNotFound');
			else setError(failure);
		} finally {
			setBusy(false);
		}
	};

	const feedback = (
		<>
			{busy ? <Loading /> : null}
			{status ? <Copy kind="danger">{t(status)}</Copy> : null}
			{error ? <Copy kind="danger">{errorMessage(t, error)}</Copy> : null}
		</>
	);

	if (!code)
		return (
			<Screen inset scroll>
				<Copy kind="title">{t('approveQr')}</Copy>
				<Copy>{t('approveQrHelp')}</Copy>
				{permission?.granted ? (
					<CameraView
						accessibilityLabel={t('qrScanner')}
						style={{
							height: 300,
							width: '100%',
							borderRadius: 12,
							overflow: 'hidden'
						}}
						barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
						onBarcodeScanned={onScan}
					/>
				) : permission ? (
					<Panel>
						<Copy kind="muted">{t('qrCameraPermission')}</Copy>
						{permission.canAskAgain ? (
							<Button label={t('allowCamera')} onPress={() => void requestPermission()} />
						) : (
							<Button label={t('openSettings')} onPress={() => void Linking.openSettings()} />
						)}
					</Panel>
				) : null}
				<Field
					label={t('qrInput')}
					autoCapitalize="none"
					autoCorrect={false}
					keyboardType="url"
					value={input}
					onChangeText={(value) => {
						setInput(value);
						setStatus(undefined);
					}}
					onSubmitEditing={() => submit(input)}
				/>
				<Button
					tone="primary"
					label={t('continue')}
					disabled={!input.trim()}
					onPress={() => submit(input)}
				/>
				{feedback}
			</Screen>
		);

	const device = request?.kind === 'device';
	const closing = request && request.status !== 'pending';
	const detail = (label: Message, value: string, mono = false) => (
		<View accessible>
			<Copy kind="muted">{t(label)}</Copy>
			<Text
				selectable
				style={{
					color: colors.text,
					fontSize: mono ? 20 : 16,
					fontFamily: mono ? 'monospace' : undefined
				}}
			>
				{value}
			</Text>
		</View>
	);

	return (
		<Screen inset scroll>
			<Copy kind="title">{t('approveQr')}</Copy>
			{request?.status === 'pending' && session ? (
				<>
					<Copy>
						{t(device ? 'qrApprovalDevice' : 'qrApprovalBrowser').replace(
							'{username}',
							session.user.username
						)}
					</Copy>
					<Copy kind="muted">{t('qrOwnWarning')}</Copy>
					{device ? <Copy kind="danger">{t('qrDeviceWarning')}</Copy> : null}
					<Panel>
						{detail('service', preferences.origin)}
						{device ? detail('deviceName', request.deviceName ?? t('notReported')) : null}
						{device
							? detail('deviceType', request.deviceType ? t(request.deviceType) : t('notReported'))
							: null}
						{detail('displayCode', formatQrDisplayCode(request.code), true)}
						{detail(
							'requestedAt',
							new Date(request.createdAt).toLocaleString(preferences.language)
						)}
					</Panel>
					{device ? (
						<Pressable
							accessibilityRole="switch"
							accessibilityLabel={t('qrConfirm')}
							accessibilityState={{ checked: confirmed, disabled: busy }}
							disabled={busy}
							onPress={() => setConfirmed((value) => !value)}
							style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
						>
							<Switch
								importantForAccessibility="no-hide-descendants"
								accessibilityElementsHidden
								value={confirmed}
								onValueChange={setConfirmed}
								disabled={busy}
							/>
							<View style={{ flex: 1 }}>
								<Copy>{t('qrConfirm')}</Copy>
							</View>
						</Pressable>
					) : null}
					<Row>
						<Button
							tone="primary"
							label={t('approve')}
							disabled={busy || (device && !confirmed)}
							onPress={() => void decide('approve')}
						/>
						<Button
							tone="danger"
							label={t('deny')}
							disabled={busy}
							onPress={() => void decide('deny')}
						/>
					</Row>
				</>
			) : closing ? (
				<Copy kind={request.status === 'approved' ? 'accent' : 'body'}>
					{t(
						request.status === 'approved'
							? 'qrApproved'
							: request.status === 'denied'
								? 'qrDenied'
								: 'qrClosed'
					)}
				</Copy>
			) : null}
			{feedback}
			{closing || status || error ? (
				<Row>
					<Button label={t('scanAnother')} disabled={busy} onPress={reset} />
					<Button
						label={t('close')}
						onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
					/>
				</Row>
			) : null}
		</Screen>
	);
}
