<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { savedProfile } from '#lib/saved-state/profile.svelte.ts';
	import ProfileSavedStateStatus from '#lib/saved-state/ProfileSavedStateStatus.svelte';
	import { enhance } from '$app/forms';
	import { untrack, tick, onMount } from 'svelte';
	import Pencil from '@lucide/svelte/icons/pencil';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Save from '@lucide/svelte/icons/save';
	import Avatar from '#lib/components/profile/Avatar.svelte';
	import AvatarEditor from '#lib/components/profile/AvatarEditor.svelte';
	import ProfileCard from '#lib/components/profile/ProfileCard.svelte';
	import LinkedDevices from '#lib/components/auth/LinkedDevices.svelte';
	import ConnectedAgents from '#lib/components/settings/ConnectedAgents.svelte';
	import InstallApp from '#lib/components/pwa/InstallApp.svelte';
	import ImageCacheSettings from '#lib/components/settings/ImageCacheSettings.svelte';
	import { getAvatar } from '#lib/profile/avatars.ts';
	import { DEFAULT_PHASE_RS_URL, getSavedPhaseRsUrl, savePhaseRsUrl } from '#lib/phase-rs.ts';
	import type { PageProps } from './$types';
	let { data, form }: PageProps = $props();
	$effect(() => {
		savedProfile.seed(data);
	});
	let saved = $derived(
		savedProfile.profile?.user.accountId === data.user.accountId ? savedProfile.profile : data
	);
	let email = $state(
		untrack(() => (form?.intent === 'email' && 'email' in form ? form.email : data.user.email))
	);
	let pending = $state(false);
	let saveError = $state('');
	let profileForm: HTMLFormElement;
	let editingAccount = untrack(() => data.user.accountId);
	let lastSavedEmail = $state(untrack(() => data.user.email));
	$effect(() => {
		if (saved.user.accountId !== editingAccount) {
			editingAccount = saved.user.accountId;
			email = saved.user.email;
			lastSavedEmail = saved.user.email;
		}
		if (saved.user.email !== lastSavedEmail) {
			if (email === lastSavedEmail) email = saved.user.email;
			lastSavedEmail = saved.user.email;
		}
	});
	let emailError = $derived(
		form?.intent === 'email' && 'errors' in form ? form.errors?.email : undefined
	);
	let phaseRsUrlInput = $state('');
	let phaseRsErrorKey = $state<'settings.phaseRs.invalid' | null>(null);
	let phaseRsStatusKey = $state<'settings.phaseRs.saved' | 'settings.phaseRs.resetSaved' | null>(
		null
	);
	onMount(() => {
		phaseRsUrlInput = getSavedPhaseRsUrl();
	});
	function submitPhaseRsUrl(event: SubmitEvent) {
		event.preventDefault();
		phaseRsErrorKey = null;
		phaseRsStatusKey = null;
		const savedUrl = savePhaseRsUrl(phaseRsUrlInput);
		if (savedUrl === null) {
			phaseRsErrorKey = 'settings.phaseRs.invalid';
			return;
		}
		phaseRsUrlInput = savedUrl === DEFAULT_PHASE_RS_URL ? '' : savedUrl;
		phaseRsStatusKey =
			savedUrl === DEFAULT_PHASE_RS_URL ? 'settings.phaseRs.resetSaved' : 'settings.phaseRs.saved';
	}
	function resetPhaseRsUrl() {
		phaseRsErrorKey = null;
		savePhaseRsUrl('');
		phaseRsUrlInput = '';
		phaseRsStatusKey = 'settings.phaseRs.resetSaved';
	}
</script>

<svelte:head>
	<title>{language.t('ui.Profile.Spellbook')}</title><meta
		name="robots"
		content="noindex, nofollow"
	/>
</svelte:head>
<div class="profile-page">
	<ProfileSavedStateStatus />
	<div class="page-title"><h1>{language.t('ui.Profile')}</h1></div>
	<p id="power-user-search" class="text-sm text-text-secondary">
		{language.t('ui.Power.user.search')} <kbd>Ctrl / Cmd + K</kbd>
	</p>
	{#if data.demoSession}
		<p role="status">{language.t('demo.disabled')}</p>
	{/if}
	<div class="profile-settings">
		<div class="profile-fields">
			<div>
				<label for="profile-username" class="label">{language.t('ui.Username')}</label><input
					id="profile-username"
					class="input"
					value={saved.user.username}
					readonly
					autocomplete="username"
				/>
			</div>
			<form
				bind:this={profileForm}
				method="POST"
				aria-busy={pending}
				use:enhance={({ formData }) => {
					const submitted = String(formData.get('email') ?? '');
					const write = savedProfile.beginWrite();
					pending = true;
					saveError = '';
					return async ({ result, update }) => {
						try {
							if (write && !write.current()) return;
							if (result.type === 'error')
								saveError = language.t('ui.Could.not.save.your.email.Try.again');
							else {
								await update({ reset: false, refreshAll: false, navigate: false });
								if (write && !write.current()) return;
								if (result.type === 'success' && result.data && 'savedEmail' in result.data) {
									const next = String(result.data.savedEmail);
									lastSavedEmail = next;
									if (email === submitted) email = next;
								}
							}
						} finally {
							write?.complete();
							pending = false;
						}
						if (result.type === 'failure') {
							await tick();
							if (write && !write.current()) return;
							profileForm.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
						}
					};
				}}
			>
				<input type="hidden" name="intent" value="email" />
				<label for="profile-email" class="label">{language.t('ui.Email')}</label>
				<input
					id="profile-email"
					name="email"
					class="input"
					type="email"
					autocomplete="email"
					maxlength={254}
					bind:value={email}
					disabled={pending || !!data.demoSession}
					aria-invalid={!!emailError}
					aria-describedby="email-help email-error"
				/>
				<p id="email-help" class="field-help">
					{language.t('ui.Optional.contact.email.Sign.in.with.your.username')}
				</p>
				<p id="email-error" class="field-error">{language.message(emailError ?? '')}</p>
				<div class="profile-save">
					<button class="btn btn-primary" disabled={pending || !!data.demoSession}>
						<Save size={16} aria-hidden="true" class="shrink-0" />{pending
							? language.t('ui.Saving')
							: language.t('ui.Save.email')}
					</button>
					<p
						role="status"
						class="text-sm text-text-secondary"
						class:text-error={!!saveError || (form?.intent === 'email' && !form.success)}
					>
						{saveError || (form?.intent === 'email' ? form.message : '')}
					</p>
				</div>
			</form>
			<div class="profile-avatar">
				<div
					class="avatar-image"
					role="img"
					aria-label={language.t('message.p0.avatar', {
						p0: String(getAvatar(saved.user.avatarId).label)
					})}
				>
					<Avatar id={saved.user.avatarId} size={88} />
				</div>
				{#if !data.demoSession}{#key saved.user.accountId}<AvatarEditor
							avatarId={saved.user.avatarId}
						/>{/key}{/if}
			</div>
			<section class="phase-rs-settings" aria-labelledby="phase-rs-heading">
				<h2 id="phase-rs-heading" class="font-body font-semibold text-section-title">
					{language.t('settings.phaseRs.title')}
				</h2>
				<form onsubmit={submitPhaseRsUrl} novalidate>
					<label for="phase-rs-url" class="label">{language.t('settings.phaseRs.label')}</label>
					<input
						id="phase-rs-url"
						name="phaseRsUrl"
						class="input"
						type="url"
						inputmode="url"
						maxlength={500}
						placeholder={DEFAULT_PHASE_RS_URL}
						bind:value={phaseRsUrlInput}
						aria-invalid={!!phaseRsErrorKey}
						aria-describedby="phase-rs-help phase-rs-error"
					/>
					<p id="phase-rs-help" class="field-help">
						{language.t('settings.phaseRs.help', { url: DEFAULT_PHASE_RS_URL })}
					</p>
					<p id="phase-rs-error" class="field-error">
						{phaseRsErrorKey ? language.t(phaseRsErrorKey) : ''}
					</p>
					<div class="profile-save">
						<button type="submit" class="btn btn-secondary">
							<Save size={16} aria-hidden="true" class="shrink-0" />
							{language.t('settings.phaseRs.save')}
						</button>
						<button type="button" class="btn btn-ghost" onclick={resetPhaseRsUrl}>
							<RotateCcw size={16} aria-hidden="true" class="shrink-0" />
							{language.t('settings.phaseRs.reset')}
						</button>
						<p role="status" class="text-sm text-text-secondary">
							{phaseRsStatusKey ? language.t(phaseRsStatusKey) : ''}
						</p>
					</div>
				</form>
			</section>
		</div>
		<div class="profile-card-summary">
			<ProfileCard
				username={saved.user.username}
				avatarId={saved.user.avatarId}
				artworkId={saved.user.artworkId}
				totals={saved.totals}
				definition={saved.card}
			/>
			<a href="/settings/profile-card" class="btn btn-secondary">
				<Pencil size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.Edit.Card')}
			</a>
			{#if saved.statsError}<p role="status" class="text-sm text-text-secondary">
					{saved.statsError}
				</p>{/if}
		</div>
	</div>
	{#if !data.demoSession}<LinkedDevices
			devices={data.devices}
			unavailable={data.devicesError}
			result={form?.deviceId === undefined ? null : form}
		/>
		<ConnectedAgents
			grants={data.grants}
			unavailable={data.grantsError}
			result={form?.grantId === undefined ? null : form}
		/>{/if}
	<section class="my-6 space-y-4" aria-labelledby="apps-installation-heading">
		<h2 id="apps-installation-heading" class="font-body font-semibold text-section-title">
			{language.t('install.settings.title')}
		</h2>
		<InstallApp release={data.appRelease} />
	</section>
	<ImageCacheSettings />
</div>

<style>
	.profile-settings {
		display: grid;
		grid-template-columns: minmax(0, 440px) minmax(0, 300px);
		gap: 3rem;
		margin-top: 1.5rem;
		justify-content: space-between;
		align-items: start;
	}
	.profile-fields {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
		min-width: 0;
		width: 100%;
		max-width: 440px;
	}
	.profile-save {
		display: flex;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
		margin-top: 1rem;
	}
	.phase-rs-settings {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding-top: 1rem;
		border-top: 1px solid var(--color-border-subtle);
	}
	.profile-avatar {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.75rem;
	}
	.avatar-image {
		display: grid;
		place-items: center;
		width: 112px;
		height: 112px;
		background: var(--color-card);
		border-radius: 50%;
	}
	.profile-card-summary {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
		min-width: 0;
	}
	.field-help {
		margin-top: 0.5rem;
		color: var(--color-text-muted);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.field-error {
		margin-top: 0.25rem;
		color: var(--color-error);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.field-error:empty {
		display: none;
	}
	@media (max-width: 760px) {
		.profile-settings {
			grid-template-columns: minmax(0, 1fr);
			gap: 2rem;
		}
		.profile-card-summary {
			width: min(100%, 300px);
			margin-inline: auto;
		}
	}
</style>
