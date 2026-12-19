<script lang="ts">
	import { untrack } from 'svelte';
	import { useLanguage } from '#lib/i18n/context.ts';
	import CardstationSlots from '#lib/components/cardstation/CardstationSlots.svelte';
	import {
		CARDSTATION_PRESETS,
		cardstationPhaseKey,
		sendCardstationCommand,
		type CardstationPreset,
		type CommandFeedback
	} from '#lib/mtg/cardstation.ts';
	import type {
		CardstationCommandRequest,
		CardstationDeviceSummary
	} from '@spellbook/contracts/cardstation-relay.ts';
	import CircleAlert from '@lucide/svelte/icons/circle-alert';
	import CloudOff from '@lucide/svelte/icons/cloud-off';
	import QrCode from '@lucide/svelte/icons/qr-code';
	import FlaskConical from '@lucide/svelte/icons/flask-conical';
	import WifiOff from '@lucide/svelte/icons/wifi-off';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const language = useLanguage();

	let devices: CardstationDeviceSummary[] = $state(untrack(() => data.devices));
	let selectedId = $state(untrack(() => data.devices[0]?.deviceId ?? ''));
	let liveLost = $state(false);
	let liveClosed = $state(false);
	let pending: CardstationCommandRequest['type'] | null = $state(null);
	let feedback: CommandFeedback | null = $state(null);
	let preset: CardstationPreset = $state('color');
	let commandSeq = 0;

	const device = $derived(devices.find((entry) => entry.deviceId === selectedId) ?? null);
	const snapshot = $derived(device?.snapshot ?? null);
	const online = $derived(device?.connectionState === 'online');
	const controlsDisabled = $derived(
		!online || liveClosed || pending !== null || !snapshot?.controlsEnabled
	);

	$effect(() => {
		const id = selectedId;
		if (!id) return;
		const source = new EventSource(
			`/api/v1/mtg/cardstation/devices/${encodeURIComponent(id)}/events`
		);
		source.addEventListener('state', (event) => {
			const summary: CardstationDeviceSummary = JSON.parse((event as MessageEvent).data);
			devices = devices.map((entry) => (entry.deviceId === summary.deviceId ? summary : entry));
			liveLost = false;
			liveClosed = false;
		});
		source.onerror = () => {
			if (source.readyState === EventSource.CLOSED) {
				liveClosed = true;
				liveLost = false;
			} else {
				liveLost = true;
			}
		};
		return () => {
			source.close();
			liveLost = false;
			liveClosed = false;
		};
	});

	function select(id: string) {
		commandSeq += 1;
		selectedId = id;
		pending = null;
		feedback = null;
	}

	async function send(command: CardstationCommandRequest) {
		if (!device) return;
		const targetId = device.deviceId;
		const seq = ++commandSeq;
		pending = command.type;
		feedback = null;
		try {
			const result = await sendCardstationCommand(targetId, command);
			if (seq === commandSeq && selectedId === targetId) feedback = result;
		} finally {
			if (seq === commandSeq && selectedId === targetId) pending = null;
		}
	}

	const feedbackText = $derived.by(() => {
		if (!feedback) return '';
		if (feedback.kind === 'rejected')
			return feedback.reason
				? language.t('cardstation.feedback.rejected', { reason: feedback.reason })
				: language.t('cardstation.feedback.rejectedNoReason');
		return language.t(`cardstation.feedback.${feedback.kind}`);
	});
	const phaseLabel = (phase: string) => {
		const key = cardstationPhaseKey(phase);
		return key ? language.t(key) : phase;
	};
	const deviceName = (entry: CardstationDeviceSummary) =>
		entry.name ?? language.t('cardstation.unnamed');
	const controls = [
		['start', 'cardstation.start'],
		['pause', 'cardstation.pause'],
		['stop', 'cardstation.stop']
	] as const;
</script>

<svelte:head><title>{language.t('cardstation.title')} | Spellbook</title></svelte:head>
<div class="page-title"><h1>{language.t('cardstation.title')}</h1></div>

{#if data.loadFailed}
	<section class="panel feedback-panel" role="alert">
		<CircleAlert size={20} aria-hidden="true" class="feedback-icon" />
		<p>{language.t('cardstation.loadFailed')}</p>
	</section>
{:else if !device}
	<section class="surface-glass empty-panel" aria-labelledby="cardstation-empty">
		<span class="empty-icon" aria-hidden="true"><QrCode size={24} /></span>
		<h2 id="cardstation-empty">{language.t('cardstation.empty.title')}</h2>
		<p>{language.t('cardstation.empty.body')}</p>
		<ol class="empty-steps">
			<li>{language.t('cardstation.empty.step1')}</li>
			<li>{language.t('cardstation.empty.step2')}</li>
			<li>{language.t('cardstation.empty.step3')}</li>
		</ol>
	</section>
{:else}
	<p class="intro">{language.t('cardstation.description')}</p>
	{#if devices.length > 1}
		<label class="field">
			<span>{language.t('cardstation.device')}</span>
			<select value={selectedId} onchange={(event) => select(event.currentTarget.value)}>
				{#each devices as entry (entry.deviceId)}
					<option value={entry.deviceId}>{deviceName(entry)}</option>
				{/each}
			</select>
		</label>
	{/if}

	<section class="panel status-panel" aria-labelledby="cardstation-status">
		<div class="status-head">
			<h2 id="cardstation-status">{deviceName(device)}</h2>
			<span class="status-tag" class:online>
				<span class="status-dot" aria-hidden="true"></span>
				{language.t(online ? 'cardstation.online' : 'cardstation.offline')}
			</span>
			{#if snapshot?.simulation}
				<span class="simulation-note">
					<FlaskConical size={14} aria-hidden="true" />
					{language.t('cardstation.simulation')}
				</span>
			{/if}
		</div>
		{#if liveClosed}
			<p class="live-hint" role="alert">
				<CloudOff size={16} aria-hidden="true" />
				{language.t('cardstation.liveClosed')}
			</p>
		{:else if liveLost}
			<p class="live-hint" role="status">
				<WifiOff size={16} aria-hidden="true" />
				{language.t('cardstation.liveLost')}
			</p>
		{/if}
		<dl class="status-grid" aria-label={language.t('cardstation.status')}>
			{#if snapshot}
				<div>
					<dt>{language.t('cardstation.phase')}</dt>
					<dd>{phaseLabel(snapshot.phase)}</dd>
				</div>
				<div>
					<dt>{language.t('cardstation.position')}</dt>
					<dd>
						{language.t(
							snapshot.positionKnown ? 'cardstation.positionKnown' : 'cardstation.positionUnknown'
						)}
					</dd>
				</div>
				<div>
					<dt>{language.t('cardstation.job')}</dt>
					<dd>
						{snapshot.job
							? language.t(`cardstation.job.${snapshot.job.status}`)
							: language.t('cardstation.job.none')}
					</dd>
				</div>
				<div>
					<dt>{language.t('cardstation.processed')}</dt>
					<dd class="tabular">{language.number(snapshot.job?.processedCount ?? 0)}</dd>
				</div>
			{/if}
			<div>
				<dt>{language.t('cardstation.lastSeen')}</dt>
				<dd>
					<time datetime={device.lastSeenAt}>
						{language.date(new Date(device.lastSeenAt), {
							dateStyle: 'medium',
							timeStyle: 'medium'
						})}
					</time>
				</dd>
			</div>
		</dl>
		{#if !snapshot}<p class="snapshot-note">{language.t('cardstation.noSnapshot')}</p>{/if}
	</section>

	<section aria-labelledby="cardstation-controls">
		<h2 id="cardstation-controls">{language.t('cardstation.controls')}</h2>
		{#if snapshot && !snapshot.controlsEnabled}
			<p>{language.t('cardstation.controlsDisabled')}</p>
		{/if}
		<div class="buttons">
			{#each controls as [type, label] (type)}
				<button type="button" disabled={controlsDisabled} onclick={() => send({ type })}>
					{language.t(pending === type ? 'cardstation.sending' : label)}
				</button>
			{/each}
		</div>
		<p>
			{snapshot?.activeRule
				? language.t('cardstation.activeRule', { name: snapshot.activeRule.name })
				: language.t('cardstation.noActiveRule')}
		</p>
		<form
			class="buttons"
			onsubmit={(event) => {
				event.preventDefault();
				void send({ type: 'set_sort_rule', rule: CARDSTATION_PRESETS[preset] });
			}}
		>
			<label class="field">
				<span>{language.t('cardstation.rule')}</span>
				<select bind:value={preset}>
					<option value="color">{language.t('cardstation.preset.color')}</option>
					<option value="rarity">{language.t('cardstation.preset.rarity')}</option>
				</select>
			</label>
			<button type="submit" disabled={controlsDisabled}>
				{language.t(pending === 'set_sort_rule' ? 'cardstation.sending' : 'cardstation.applyRule')}
			</button>
		</form>
		<p role="status" aria-live="polite" class:error={feedback && feedback.kind !== 'accepted'}>
			{feedbackText}
		</p>
	</section>

	{#if snapshot}<CardstationSlots {snapshot} />{/if}
{/if}

<style>
	.intro {
		margin-bottom: 1rem;
	}
	.feedback-panel {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 1rem 1.25rem;
		border-radius: var(--radius-card);
		color: var(--color-destructive);
	}
	.feedback-panel p {
		color: var(--color-text-primary);
	}
	.empty-panel {
		max-width: 36rem;
		margin-top: 2rem;
		padding: 2rem;
		border-radius: var(--radius-panel);
	}
	.empty-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 3rem;
		height: 3rem;
		border: 1px solid var(--surface-glass-border);
		border-radius: var(--radius-card);
		background: var(--color-surface);
		color: var(--color-primary);
	}
	.empty-panel h2 {
		margin-top: 1rem;
		font-size: var(--text-section-title);
		line-height: var(--text-section-title--line-height);
	}
	.empty-panel p {
		margin-top: 0.4rem;
		color: var(--color-text-secondary);
	}
	.empty-steps {
		display: grid;
		gap: 0.4rem;
		margin: 1.1rem 0 0;
		padding-left: 1.4rem;
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.empty-steps li::marker {
		color: var(--color-primary);
		font-weight: 600;
	}
	section {
		margin-block: 1.5rem;
	}
	h2 {
		font-weight: 600;
	}
	.status-panel {
		padding: 1.25rem;
		border-radius: var(--radius-panel);
	}
	.status-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem 0.75rem;
	}
	.status-tag {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 24px;
		padding: 0 0.55rem;
		border: 1px solid var(--color-border);
		border-radius: 0.3rem;
		background: var(--color-surface);
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--color-destructive);
	}
	.status-tag.online {
		color: var(--color-success);
	}
	.status-dot {
		width: 0.45rem;
		height: 0.45rem;
		border-radius: 999px;
		background: currentColor;
	}
	.simulation-note {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		font-size: 0.75rem;
		color: var(--color-text-muted);
	}
	.live-hint {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin: 0.85rem 0 0;
		padding: 0.6rem 0.75rem;
		border: 1px solid color-mix(in srgb, var(--color-warning) 40%, var(--color-border));
		border-radius: var(--radius-control);
		background: color-mix(in srgb, var(--color-warning) 10%, var(--color-surface));
		font-size: var(--text-body-compact);
	}
	.status-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
		gap: 0.75rem;
		margin: 1rem 0 0;
	}
	.status-grid > div {
		padding: 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--color-surface);
	}
	.status-grid dt {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-muted);
	}
	.status-grid dd {
		margin-top: 0.2rem;
		font-weight: 600;
	}
	.tabular {
		font-variant-numeric: tabular-nums;
	}
	.snapshot-note {
		margin-top: 0.85rem;
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
	}
	.field {
		display: grid;
		gap: 0.25rem;
	}
	.buttons {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		gap: 0.5rem;
		margin-block: 0.75rem;
	}
	select,
	button {
		min-height: 44px;
		max-width: 100%;
		border: 1px solid var(--color-text-secondary);
		border-radius: 0.25rem;
		padding: 0.25rem 0.75rem;
	}
	button:disabled {
		opacity: 0.5;
	}
	.error {
		font-weight: 600;
	}
</style>
