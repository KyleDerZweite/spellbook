// Writes the release version into app.json before CI generates the Android project.
// Usage: node scripts/set-release-version.mjs [tag]   (no tag: manual build, uses GITHUB_RUN_NUMBER)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const STAGES = ['prealpha', 'alpha', 'beta', 'rc'];
const STAGE_SIZE = 200;
const STABLE_SLOT = 999;
// Highest versionCode Google Play accepts.
const MAX_VERSION_CODE = 2_100_000_000;

/**
 * Each X.Y.Z owns 1000 codes: pre-releases take the low ones in stage order and the stable release
 * takes the last, so every newer release installs over an older one.
 */
function tagVersionCode(tag) {
	const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([a-z]+)\.(\d+))?$/.exec(tag);
	if (!match) throw new Error(`Unsupported release tag '${tag}'`);
	const [major, minor, patch] = match.slice(1, 4).map(Number);
	const stage = STAGES.indexOf(match[4]);
	const number = Number(match[5]);
	if (minor > 99 || patch > 99 || (match[4] && (stage < 0 || number >= STAGE_SIZE)))
		throw new Error(`Release tag '${tag}' does not fit the versionCode scheme`);
	const slot = match[4] ? stage * STAGE_SIZE + number : STABLE_SLOT;
	const versionCode = (major * 10_000 + minor * 100 + patch) * 1000 + slot;
	if (versionCode < 1 || versionCode > MAX_VERSION_CODE)
		throw new Error(`Release tag '${tag}' does not fit the versionCode scheme`);
	return versionCode;
}

/** Manual builds keep the app.json version and use the run number, so any release updates them. */
export function releaseVersion(tag, runNumber, currentVersion) {
	if (tag) return { version: tag.replace(/^v/, ''), versionCode: tagVersionCode(tag) };
	return {
		version: currentVersion,
		versionCode: Math.min(99_999, Math.max(1, Math.trunc(Number(runNumber)) || 1))
	};
}

export function setReleaseVersion(path, tag, runNumber) {
	const config = JSON.parse(readFileSync(path, 'utf8'));
	const release = releaseVersion(tag, runNumber, config.expo.version);
	config.expo.version = release.version;
	config.expo.android.versionCode = release.versionCode;
	writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);
	return release;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	const path = fileURLToPath(new URL('../app.json', import.meta.url));
	const release = setReleaseVersion(path, process.argv[2], process.env.GITHUB_RUN_NUMBER);
	console.log(`version ${release.version}, versionCode ${release.versionCode}`);
}
