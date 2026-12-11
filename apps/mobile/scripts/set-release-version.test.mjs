import assert from 'node:assert/strict';
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { releaseVersion, setReleaseVersion } from './set-release-version.mjs';

test('tags set the version and a versionCode', () => {
	assert.deepEqual(releaseVersion('v0.1.0'), { version: '0.1.0', versionCode: 100_999 });
	assert.deepEqual(releaseVersion('v0.1.1'), { version: '0.1.1', versionCode: 101_999 });
	assert.deepEqual(releaseVersion('v0.2.0-beta.1'), {
		version: '0.2.0-beta.1',
		versionCode: 200_401
	});
});

test('versionCode increases with every release', () => {
	const codes = [
		'v0.1.0-prealpha.1',
		'v0.1.0-alpha.2',
		'v0.1.0-beta.3',
		'v0.1.0-rc.1',
		'v0.1.0',
		'v0.1.1',
		'v0.2.0-beta.1',
		'v0.2.0-beta.10',
		'v0.2.0',
		'v0.10.0',
		'v1.0.0'
	].map((tag) => releaseVersion(tag).versionCode);
	// The published v0.1.0 APK has versionCode 1.
	assert.ok(codes[0] > 1);
	codes.slice(1).forEach((code, index) => assert.ok(code > codes[index]));
});

test('manual builds keep the version and stay below releases', () => {
	assert.deepEqual(releaseVersion('', '42', '0.1.0'), { version: '0.1.0', versionCode: 42 });
	assert.deepEqual(releaseVersion(undefined, undefined, '0.1.0'), {
		version: '0.1.0',
		versionCode: 1
	});
});

test('unsupported tags fail', () => {
	for (const tag of [
		'v1',
		'vnext',
		'v0.100.0',
		'v0.1.100',
		'v210.0.0',
		'v1.0.0-rc.200',
		'v1.0.0-x.1'
	])
		assert.throws(() => releaseVersion(tag), /Release tag|Unsupported/, tag);
});

test('only version and versionCode change in app.json', (t) => {
	const directory = mkdtempSync(join(tmpdir(), 'release-version-'));
	t.after(() => rmSync(directory, { recursive: true }));
	const path = join(directory, 'app.json');
	copyFileSync(new URL('../app.json', import.meta.url), path);
	const expected = JSON.parse(readFileSync(path, 'utf8'));
	expected.expo.version = '0.1.1';
	expected.expo.android.versionCode = 101_999;
	setReleaseVersion(path, 'v0.1.1');
	assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), expected);
});
