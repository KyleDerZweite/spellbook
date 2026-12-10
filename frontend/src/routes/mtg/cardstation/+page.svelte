<script lang="ts">
	import { untrack } from 'svelte';
	import { useLanguage } from '#lib/i18n/context.ts';
	import CardstationSlots from '#lib/components/cardstation/CardstationSlots.svelte';
	import {
		CARDSTATION_PRESETS,
		sendCardstationCommand,
		type CardstationPreset,
		type CommandFeedback
	} from '#lib/mtg/cardstation.ts';
	import type {
		CardstationCommandRequest,
		CardstationDeviceSummary
	} from '@spellbook/contracts/cardstation-relay.ts';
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
<p class="intro">{language.t('cardstation.description')}</p>

{#if data.loadFailed}
	<p role="alert">{language.t('cardstation.loadFailed')}</p>
{:else if !device}
	<section aria-labelledby="cardstation-empty">
		<h2 id="cardstation-empty">{language.t('cardstation.empty.title')}</h2>
		<p>{language.t('cardstation.empty.body')}</p>
	</section>
{:else}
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

	<section aria-labelledby="cardstation-status">
		<h2 id="cardstation-status">
			{deviceName(device)}
			<span class="badge" class:online>
				{language.t(online ? 'cardstation.online' : 'cardstation.offline')}
			</span>
			{#if snapshot?.simulation}
				<span class="badge">{language.t('cardstation.simulation')}</span>
			{/if}
		</h2>
		{#if liveClosed}
			<p role="alert">{language.t('cardstation.liveClosed')}</p>
		{:else if liveLost}
			<p role="status">{language.t('cardstation.liveLost')}</p>
		{/if}
		<dl aria-label={language.t('cardstation.status')}>
			{#if snapshot}
				<div>
					<dt>{language.t('cardstation.phase')}</dt>
					<dd>{snapshot.phase}</dd>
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
					<dd>{language.number(snapshot.job?.processedCount ?? 0)}</dd>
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
		{#if !snapshot}<p>{language.t('cardstation.noSnapshot')}</p>{/if}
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
	section {
		margin-block: 1.5rem;
		padding-block: 1rem;
		border-top: 1px solid var(--color-text-secondary);
	}
	h2 {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		font-weight: 600;
	}
	.badge {
		border: 1px solid currentColor;
		border-radius: 999px;
		padding-inline: 0.5rem;
		font-size: 0.75rem;
		font-weight: 500;
	}
	.badge.online {
		font-weight: 700;
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1.5rem;
		margin-block: 0.75rem;
	}
	dt {
		font-size: 0.75rem;
		color: var(--color-text-secondary);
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
