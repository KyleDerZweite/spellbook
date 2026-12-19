import assert from 'node:assert/strict';
import test from 'node:test';
import { checkForAppUpdate, isApkDownloadUrl, isNewerVersion } from '../src/updates.ts';

test('compares semantic versions including pre-releases', () => {
	assert.equal(isNewerVersion('0.1.0', 'v0.1.1'), true);
	assert.equal(isNewerVersion('0.1.1', 'v0.1.1'), false);
	assert.equal(isNewerVersion('0.2.0-beta.1', 'v0.2.0'), true);
	assert.equal(isNewerVersion('0.2.0', 'v0.2.0-beta.1'), false);
	assert.equal(isNewerVersion('0.2.0-beta.2', 'v0.2.0-beta.10'), true);
	assert.equal(isNewerVersion('invalid', 'v0.1.0'), false);
});

test('accepts only HTTPS APK asset URLs', () => {
	assert.equal(isApkDownloadUrl('https://github.com/o/r/releases/download/v1/app.apk'), true);
	assert.equal(isApkDownloadUrl('https://github.com/o/r/releases/download/v1/APP.APK'), true);
	assert.equal(isApkDownloadUrl('http://github.com/o/r/app.apk'), false);
	assert.equal(isApkDownloadUrl('https://github.com/o/r/releases/tag/v1'), false);
	assert.equal(isApkDownloadUrl('not a url'), false);
});

test('selects the release APK asset and reports its version', async (t) => {
	const original = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = original;
	});
	globalThis.fetch = async () =>
		new Response(
			JSON.stringify({
				tag_name: 'v0.2.0',
				html_url: 'https://github.com/KyleDerZweite/spellbook/releases/tag/v0.2.0',
				assets: [
					{ browser_download_url: 'https://github.com/KyleDerZweite/spellbook/releases/notes.txt' },
					{
						browser_download_url:
							'https://github.com/KyleDerZweite/spellbook/releases/download/v0.2.0/spellbook-v0.2.0.apk'
					}
				]
			}),
			{ status: 200, headers: { 'Content-Type': 'application/json' } }
		);
	assert.deepEqual(await checkForAppUpdate('0.1.0'), {
		status: 'available',
		version: '0.2.0',
		downloadUrl:
			'https://github.com/KyleDerZweite/spellbook/releases/download/v0.2.0/spellbook-v0.2.0.apk',
		releaseUrl: 'https://github.com/KyleDerZweite/spellbook/releases/tag/v0.2.0'
	});
});

test('falls back to the release page when no APK asset exists', async (t) => {
	const original = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = original;
	});
	const releaseUrl = 'https://github.com/KyleDerZweite/spellbook/releases/tag/v0.2.0';
	globalThis.fetch = async () =>
		new Response(
			JSON.stringify({
				tag_name: 'v0.2.0',
				html_url: releaseUrl,
				assets: [{ browser_download_url: 'https://github.com/KyleDerZweite/spellbook/notes.txt' }]
			}),
			{ status: 200 }
		);
	assert.equal((await checkForAppUpdate('0.1.0')).downloadUrl, releaseUrl);
});

test('reports unavailable on HTTP errors or malformed payloads', async (t) => {
	const original = globalThis.fetch;
	t.after(() => {
		globalThis.fetch = original;
	});
	globalThis.fetch = async () => new Response('{}', { status: 503 });
	assert.deepEqual(await checkForAppUpdate('0.1.0'), { status: 'unavailable' });
	globalThis.fetch = async () => new Response(JSON.stringify({ tag_name: 1 }), { status: 200 });
	assert.deepEqual(await checkForAppUpdate('0.1.0'), { status: 'unavailable' });
	globalThis.fetch = async () => {
		throw new TypeError('offline');
	};
	assert.deepEqual(await checkForAppUpdate('0.1.0'), { status: 'unavailable' });
});
