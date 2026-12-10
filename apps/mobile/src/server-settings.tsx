import { useEffect, useState } from 'react';
import { errorMessage } from './i18n';
import { useApp } from './session';
import { defaultServerOrigin, normalizeOrigin } from './settings';
import { Button, Copy, Field, Panel } from './ui';

export function ServerSettings({
	disabled = false,
	onSave
}: {
	disabled?: boolean;
	onSave: (origin: string) => Promise<void>;
}) {
	const { preferences, hasServerOverride, session, suspended, t } = useApp();
	const [draft, setDraft] = useState(preferences.origin);
	const [invalid, setInvalid] = useState(false);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState<unknown>();
	const locked = !!session || suspended;

	useEffect(() => {
		setDraft(preferences.origin);
	}, [preferences.origin]);

	const save = async (origin: string) => {
		setPending(true);
		setInvalid(false);
		setError(undefined);
		try {
			await onSave(origin);
			setDraft(origin || defaultServerOrigin);
		} catch (failure) {
			setError(failure);
		} finally {
			setPending(false);
		}
	};

	return (
		<Panel>
			<Copy kind="heading">{t('server')}</Copy>
			{locked ? (
				<Copy>{preferences.origin}</Copy>
			) : (
				<Field
					label={t('serverUrl')}
					autoCapitalize="none"
					autoCorrect={false}
					keyboardType="url"
					editable={!disabled && !pending}
					value={draft}
					onChangeText={(value) => {
						setDraft(value);
						setInvalid(false);
					}}
				/>
			)}
			<Copy kind="muted">
				{t(locked ? 'switchServer' : __DEV__ ? 'localServerHint' : 'serverHint')}
			</Copy>
			{invalid ? <Copy kind="danger">{t('invalidServer')}</Copy> : null}
			{error ? <Copy kind="danger">{errorMessage(t, error)}</Copy> : null}
			{!locked && (
				<>
					<Button
						label={t('save')}
						disabled={disabled || pending || draft === preferences.origin}
						onPress={() => {
							const origin = normalizeOrigin(draft);
							if (origin) void save(origin);
							else setInvalid(true);
						}}
					/>
					{hasServerOverride && (
						<Button
							label={t('resetServer')}
							disabled={disabled || pending}
							onPress={() => void save('')}
						/>
					)}
				</>
			)}
		</Panel>
	);
}
