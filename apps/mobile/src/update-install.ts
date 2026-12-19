import { File, Paths } from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import { isApkDownloadUrl } from './updates';

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const APK_MIME_TYPE = 'application/vnd.android.package-archive';
const APK_FILE_NAME = 'spellbook-update.apk';

export type UpdateInstallOptions = {
	signal?: AbortSignal;
	onProgress?: (percent: number | null) => void;
	onReady?: () => void;
};

export class UpdateInstallError extends Error {
	constructor(
		readonly stage: 'unsupported' | 'download' | 'install',
		cause?: unknown
	) {
		super(`Update ${stage} failed`);
		this.name = 'UpdateInstallError';
		if (cause !== undefined) this.cause = cause;
	}
}

export function canInstallUpdateInApp(url: string): boolean {
	return Platform.OS === 'android' && isApkDownloadUrl(url);
}

export async function downloadUpdateApk(
	url: string,
	options: UpdateInstallOptions = {}
): Promise<File> {
	if (Platform.OS !== 'android' || !isApkDownloadUrl(url))
		throw new UpdateInstallError('unsupported');
	const destination = new File(Paths.cache, APK_FILE_NAME);
	try {
		const file = await File.downloadFileAsync(url, destination, {
			idempotent: true,
			signal: options.signal,
			onProgress: ({ bytesWritten, totalBytes }) => {
				options.onProgress?.(
					totalBytes > 0 ? Math.min(100, Math.round((bytesWritten / totalBytes) * 100)) : null
				);
			}
		});
		if (!file.exists || file.size === 0) throw new UpdateInstallError('download');
		return file;
	} catch (error) {
		try {
			if (destination.exists) destination.delete();
		} catch {
			// Best-effort cleanup of a partial download.
		}
		if (error instanceof UpdateInstallError) throw error;
		throw new UpdateInstallError('download', error);
	}
}

export async function openUpdateInstaller(file: File): Promise<void> {
	if (Platform.OS !== 'android' || !file.contentUri) throw new UpdateInstallError('unsupported');
	try {
		await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
			data: file.contentUri,
			type: APK_MIME_TYPE,
			flags: FLAG_GRANT_READ_URI_PERMISSION
		});
	} catch (error) {
		throw new UpdateInstallError('install', error);
	}
}

/** Downloads the release APK into cache and hands it to Android's package installer. */
export async function installUpdateApk(
	url: string,
	options: UpdateInstallOptions = {}
): Promise<void> {
	const file = await downloadUpdateApk(url, options);
	if (options.signal?.aborted) return;
	options.onReady?.();
	await openUpdateInstaller(file);
}
