<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { enhance } from '$app/forms';
	import AccountLayout from '#lib/components/auth/AccountLayout.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	let pending = $state(false);
	const fields = [
		'client_id',
		'redirect_uri',
		'response_type',
		'scope',
		'state',
		'code_challenge',
		'code_challenge_method',
		'resource'
	] as const;

	function scopeLabel(scope: string) {
		switch (scope) {
			case 'catalog:read':
				return language.t('oauth.consent.scope.catalog.read');
			case 'inventory:read':
				return language.t('oauth.consent.scope.inventory.read');
			case 'decks:read':
				return language.t('oauth.consent.scope.decks.read');
			default:
				return scope;
		}
	}
</script>

<svelte:head>
	<title>{language.t('oauth.consent.title')}</title><meta name="robots" content="noindex" /><meta
		name="referrer"
		content="no-referrer"
	/>
</svelte:head>

<AccountLayout title={language.t('oauth.consent.title')}>
	<div class="space-y-5">
		{#if form?.message}
			<p role="alert" class="text-error">{language.message(form.message)}</p>
		{/if}
		{#if data.demoSession}
			<p role="status" class="text-sm text-error">{language.t('oauth.consent.demo')}</p>
		{/if}
		<div>
			<p class="text-sm text-text-secondary">{language.t('oauth.consent.requesting')}</p>
			<h2 class="font-body text-section-title font-semibold">{data.preview.client.name}</h2>
		</div>
		<dl class="consent-details">
			<div>
				<dt>{language.t('oauth.consent.clientId')}</dt>
				<dd class="font-mono text-meta break-all">{data.preview.client.clientId}</dd>
			</div>
			<div>
				<dt>{language.t('oauth.consent.redirectHost')}</dt>
				<dd class="font-semibold break-all">{data.preview.client.redirectHost}</dd>
			</div>
			<div>
				<dt>{language.t('oauth.consent.redirectUri')}</dt>
				<dd class="font-mono text-meta break-all">{data.preview.client.redirectUri}</dd>
			</div>
		</dl>
		<p class="text-sm text-text-secondary">
			{language.t('oauth.consent.signedInAs', { username: data.username })}
		</p>
		<section aria-labelledby="consent-scopes-title">
			<h2 id="consent-scopes-title" class="font-body text-body font-semibold">
				{language.t('oauth.consent.scopes.title')}
			</h2>
			<ul class="consent-scopes">
				{#each data.preview.scopes as scope (scope)}
					<li>{scopeLabel(scope)}</li>
				{/each}
			</ul>
			<p class="text-sm text-text-secondary">{language.t('oauth.consent.readOnly')}</p>
		</section>
		<p class="text-sm text-text-secondary">{language.t('oauth.consent.warning')}</p>
		{#if !data.demoSession}
			<form
				method="POST"
				class="flex flex-wrap gap-3"
				aria-busy={pending}
				use:enhance={() => {
					pending = true;
					return async ({ update }) => {
						try {
							await update({ reset: false });
						} finally {
							pending = false;
						}
					};
				}}
			>
				<input type="hidden" name="review" value={data.preview.review} />
				{#each fields as key}
					{#if data.fields[key] !== null}
						<input type="hidden" name={key} value={data.fields[key] ?? ''} />
					{/if}
				{/each}
				<button name="decision" value="approve" class="btn btn-primary" disabled={pending}>
					{pending ? language.t('ui.Please.wait') : language.t('oauth.consent.approve')}
				</button>
				<button
					name="decision"
					value="deny"
					class="btn btn-secondary"
					formnovalidate
					disabled={pending}
				>
					{language.t('oauth.consent.deny')}
				</button>
			</form>
		{/if}
	</div>
</AccountLayout>

<style>
	.consent-details {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		padding: 1rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--surface-solid);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.consent-details dt {
		color: var(--color-text-secondary);
	}
	.consent-details dd {
		margin-top: 0.125rem;
		overflow-wrap: anywhere;
	}
	.consent-scopes {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
		margin: 0.5rem 0 0.75rem;
		padding-left: 1.25rem;
		list-style: disc;
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
</style>
