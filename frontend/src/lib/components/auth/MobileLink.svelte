<script lang="ts">
	import type { MessageKey } from '#lib/i18n/messages.ts';
	import type { QrLinkCreated, QrRequestInfo } from '@spellbook/contracts/auth.ts';
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { onDestroy } from 'svelte';
	import { invalidateAll } from '$app/navigation';

	type Phase = 'idle' | 'creating' | 'scan' | 'review' | 'approved';
	let phase = $state<Phase>('idle');
	let image = $state('');
	let claim = $state<QrRequestInfo | null>(null);
	let confirmed = $state(false);
	let deciding = $state(false);
	let message = $state<MessageKey | null>(null);
	let code = '';
	let expires = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	// Aborting ends the current link; requests from an aborted link never change state.
	let link = new AbortController();

	function finish(text: MessageKey | null) {
		link.abort();
		clearTimeout(timer);
		phase = 'idle';
		image = '';
		claim = null;
		message = text;
	}
	onDestroy(() => {
		link.abort();
		clearTimeout(timer);
	});

	async function send<T>(path: string, signal: AbortSignal, body?: object): Promise<T> {
		const response = await fetch(path, {
			method: body ? 'POST' : 'GET',
			...(body && {
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			}),
			cache: 'no-store',
			signal: AbortSignal.any([signal, AbortSignal.timeout(15000)])
		});
		if (!response.ok) throw new Error('Mobile link request failed');
		return response.json();
	}
	const requestPath = () => `/api/v1/auth/qr/requests/${code}`;

	async function start() {
		finish(null);
		link = new AbortController();
		const { signal } = link;
		phase = 'creating';
		confirmed = false;
		try {
			const created = await send<QrLinkCreated>('/api/v1/auth/qr/links', signal, {});
			const { toDataURL } = await import('qrcode');
			const rendered = await toDataURL(created.qrUrl, {
				width: 256,
				margin: 4,
				errorCorrectionLevel: 'M'
			});
			if (signal.aborted) return;
			code = created.code;
			expires = Date.parse(created.expiresAt);
			image = rendered;
			phase = 'scan';
			message = 'mobileLink.scan';
			schedule(signal);
		} catch {
			if (!signal.aborted) finish('mobileLink.failed');
		}
	}

	function schedule(signal: AbortSignal) {
		clearTimeout(timer);
		timer = setTimeout(() => poll(signal), 3000);
	}
	async function poll(signal: AbortSignal) {
		try {
			show(await send<QrRequestInfo>(requestPath(), signal), signal);
		} catch {
			// A missed poll retries until the code expires.
		}
		if (signal.aborted) return;
		if (Date.now() >= expires) finish('mobileLink.ended');
		else schedule(signal);
	}
	function show(info: QrRequestInfo, signal: AbortSignal) {
		if (signal.aborted) return;
		if (info.status === 'consumed') {
			finish('mobileLink.linked');
			void invalidateAll();
		} else if (info.status === 'denied') finish('mobileLink.denied');
		else if (info.status === 'expired') finish('mobileLink.ended');
		else if (info.status === 'approved') {
			phase = 'approved';
			message = 'mobileLink.approved';
		} else if (info.comparisonCode && phase === 'scan') {
			claim = info;
			image = '';
			phase = 'review';
			message = 'mobileLink.review';
		}
	}

	async function decide(decision: 'approve' | 'deny') {
		const { signal } = link;
		deciding = true;
		try {
			show(
				await send<QrRequestInfo>(`${requestPath()}/decision`, signal, {
					decision,
					...(decision === 'approve' && { confirmed })
				}),
				signal
			);
		} catch {
			if (!signal.aborted) message = 'mobileLink.decisionFailed';
		} finally {
			deciding = false;
		}
	}
</script>

<div class="mobile-link">
	<p role="status" class="text-sm">{message ? language.t(message) : ''}</p>
	{#if phase === 'idle' || phase === 'creating'}
		<button type="button" class="btn btn-secondary" disabled={phase === 'creating'} onclick={start}>
			{phase === 'creating' ? language.t('ui.Please.wait') : language.t('mobileLink.start')}
		</button>
	{:else if phase === 'scan'}
		<img src={image} width="256" height="256" alt={language.t('mobileLink.qr')} />
		<button
			type="button"
			class="btn btn-secondary"
			disabled={deciding}
			onclick={() => decide('deny')}
		>
			{language.t('ui.Cancel')}
		</button>
	{:else if phase === 'review' && claim}
		<dl class="text-sm">
			<dt class="text-text-secondary">{language.t('qr.device.name')}</dt>
			<dd class="break-all">{claim.deviceName}</dd>
			<dt class="text-text-secondary">{language.t('qr.displayCode')}</dt>
			<dd class="font-mono text-lg">{claim.comparisonCode}</dd>
		</dl>
		<p id="mobile-link-warning" class="text-sm font-semibold">{language.t('qr.device.warning')}</p>
		<label class="flex items-start gap-2">
			<input type="checkbox" bind:checked={confirmed} aria-describedby="mobile-link-warning" />
			<span>{language.t('qr.device.confirm')}</span>
		</label>
		<div class="flex flex-wrap gap-2">
			<button
				type="button"
				class="btn btn-primary"
				disabled={deciding || !confirmed}
				onclick={() => decide('approve')}
			>
				{deciding ? language.t('ui.Please.wait') : language.t('ui.Approve.sign.in')}
			</button>
			<button
				type="button"
				class="btn btn-secondary"
				disabled={deciding}
				onclick={() => decide('deny')}
			>
				{language.t('ui.Deny')}
			</button>
		</div>
	{/if}
</div>

<style>
	.mobile-link {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.75rem;
	}
	[role='status']:empty {
		display: none;
	}
	img {
		max-width: 100%;
		height: auto;
		border-radius: 0.5rem;
	}
	dt:not(:first-child) {
		margin-top: 0.5rem;
	}
</style>
