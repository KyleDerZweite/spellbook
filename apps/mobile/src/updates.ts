export const GITHUB_LATEST_RELEASE_URL =
	'https://api.github.com/repos/KyleDerZweite/spellbook/releases/latest';

const TIMEOUT_MS = 5000;

export type UpdateCheck =
	| { status: 'available'; version: string; downloadUrl: string; releaseUrl: string }
	| { status: 'up-to-date' }
	| { status: 'unavailable' };

export type AvailableUpdate = Extract<UpdateCheck, { status: 'available' }>;

type Version = { core: [number, number, number]; prerelease: string };

/** Only HTTPS release assets with an APK path may be handed to the in-app installer. */
export function isApkDownloadUrl(url: string): boolean {
	try {
		const parsed = new URL(url);
		return parsed.protocol === 'https:' && parsed.pathname.toLowerCase().endsWith('.apk');
	} catch {
		return false;
	}
}

function parseVersion(value: string): Version | undefined {
	const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+.*)?$/.exec(value.trim());
	if (!match) return undefined;
	return {
		core: [Number(match[1]), Number(match[2]), Number(match[3])],
		prerelease: match[4] ?? ''
	};
}

/** True when `latestTag` is a strictly newer semantic version than `current`. */
export function isNewerVersion(current: string, latestTag: string): boolean {
	const a = parseVersion(current);
	const b = parseVersion(latestTag);
	if (!a || !b) return false;
	for (let index = 0; index < 3; index++) {
		if (a.core[index] !== b.core[index]) return b.core[index] > a.core[index];
	}
	// A release outranks its pre-releases; otherwise compare pre-release identifiers.
	if (a.prerelease === b.prerelease) return false;
	if (!b.prerelease) return true;
	if (!a.prerelease) return false;
	return b.prerelease.localeCompare(a.prerelease, 'en', { numeric: true }) > 0;
}

type Release = {
	tag_name?: unknown;
	html_url?: unknown;
	assets?: { browser_download_url?: unknown }[];
};

export async function checkForAppUpdate(
	currentVersion: string,
	signal?: AbortSignal
): Promise<UpdateCheck> {
	const timeout = AbortSignal.timeout(TIMEOUT_MS);
	try {
		const response = await fetch(GITHUB_LATEST_RELEASE_URL, {
			headers: { Accept: 'application/vnd.github+json' },
			signal: signal ? AbortSignal.any([signal, timeout]) : timeout
		});
		if (!response.ok) return { status: 'unavailable' };
		const release = (await response.json()) as Release;
		if (typeof release.tag_name !== 'string' || typeof release.html_url !== 'string')
			return { status: 'unavailable' };
		if (!isNewerVersion(currentVersion, release.tag_name)) return { status: 'up-to-date' };
		const apk = release.assets
			?.map((asset) => asset.browser_download_url)
			.find((url): url is string => typeof url === 'string' && isApkDownloadUrl(url));
		return {
			status: 'available',
			version: release.tag_name.replace(/^v/, ''),
			downloadUrl: apk ?? release.html_url,
			releaseUrl: release.html_url
		};
	} catch {
		return { status: 'unavailable' };
	}
}
