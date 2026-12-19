<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { enhance } from '$app/forms';
	import ConfirmationDialog from '#lib/components/ui/dialog/ConfirmationDialog.svelte';
	import type { ConnectedAgentGrant } from '#lib/oauth/types.ts';
	import type { SubmitFunction } from '$app/forms';

	let {
		grants,
		unavailable = false,
		result
	}: {
		grants: ConnectedAgentGrant[];
		unavailable?: boolean;
		result?: { success: boolean; message: string } | null;
	} = $props();
	let pending = $state<string | null>(null);
	let revoking = $state<ConnectedAgentGrant | null>(null);
	let revokeError = $state('');
	let revokeTrigger: HTMLButtonElement | null = null;

	const when = (value: string) =>
		language.date(new Date(value), { dateStyle: 'medium', timeStyle: 'short' });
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
	const scopeSummary = (grant: ConnectedAgentGrant) => grant.scopes.map(scopeLabel).join(' · ');
	const submit =
		(grantId: string): SubmitFunction =>
		() => {
			pending = grantId;
			revokeError = '';
			return async ({ result: outcome, update }) => {
				try {
					await update({ reset: false });
					if (outcome.type === 'success') revoking = null;
					else if (outcome.type === 'failure') revokeError = String(outcome.data?.message ?? '');
					else if (outcome.type === 'error')
						revokeError = language.t('notice.Could.not.revoke.the.agent.Try.again');
				} finally {
					pending = null;
				}
			};
		};
</script>

<section class="connected-agents" aria-labelledby="connected-agents-title">
	<h2 id="connected-agents-title">{language.t('connectedAgents.title')}</h2>
	<p class="text-sm text-text-secondary">{language.t('connectedAgents.description')}</p>
	{#if result?.message}<p
			role="status"
			class="text-sm"
			class:text-error={!result.success}
			class:text-text-secondary={result.success}
		>
			{language.message(result.message)}
		</p>{/if}
	{#if unavailable}
		<p role="alert" class="text-sm text-error">{language.t('connectedAgents.unavailable')}</p>
	{:else if grants.length === 0}
		<p class="text-sm text-text-secondary">{language.t('connectedAgents.empty')}</p>
	{:else}
		<ul class="agent-list">
			{#each grants as grant (grant.id)}
				<li class="agent">
					<div class="agent-summary">
						<p class="agent-name">{grant.clientName}</p>
						<p class="text-sm text-text-secondary">{scopeSummary(grant)}</p>
						<p class="font-mono text-meta text-text-muted break-all">{grant.clientId}</p>
						<p class="text-sm text-text-secondary">
							{language.t('connectedAgents.connected', { date: when(grant.createdAt) })}
							· {grant.lastUsedAt
								? language.t('connectedAgents.lastUsed', { date: when(grant.lastUsedAt) })
								: language.t('connectedAgents.neverUsed')}
						</p>
					</div>
					<div class="agent-actions">
						<button
							type="button"
							class="btn btn-secondary"
							disabled={pending === grant.id}
							aria-label={language.t('connectedAgents.revoke.aria', { name: grant.clientName })}
							onclick={(event) => {
								revokeTrigger = event.currentTarget;
								revokeError = '';
								revoking = grant;
							}}
						>
							{language.t('connectedAgents.revoke')}
						</button>
					</div>
					<noscript>
						<form method="POST" class="agent-actions">
							<input type="hidden" name="intent" value="grant-revoke" />
							<input type="hidden" name="grantId" value={grant.id} />
							<label class="flex items-center gap-2">
								<input type="checkbox" name="confirm" value="yes" required />
								{language.t('connectedAgents.revoke.title', { name: grant.clientName })}
							</label>
							<button class="btn btn-secondary">
								{language.t('connectedAgents.revoke.confirm')}
							</button>
						</form>
					</noscript>
				</li>
			{/each}
		</ul>
	{/if}
</section>

{#if revoking}
	{@const target = revoking}
	<ConfirmationDialog
		open
		title={language.t('connectedAgents.revoke.title', { name: target.clientName })}
		description={language.t('connectedAgents.revoke.description')}
		pending={pending === target.id}
		error={revokeError}
		onCancel={() => (revoking = null)}
		onCloseAutoFocus={(event) => {
			event.preventDefault();
			revokeTrigger?.focus({ preventScroll: true });
		}}
	>
		<form method="POST" use:enhance={submit(target.id)}>
			<input type="hidden" name="intent" value="grant-revoke" />
			<input type="hidden" name="grantId" value={target.id} />
			<input type="hidden" name="confirm" value="yes" />
			<button class="btn btn-primary" disabled={pending === target.id}>
				{pending === target.id
					? language.t('ui.Please.wait')
					: language.t('connectedAgents.revoke.confirm')}
			</button>
		</form>
	</ConfirmationDialog>
{/if}

<style>
	.connected-agents {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		margin-top: 2rem;
		max-width: 720px;
	}
	.connected-agents h2 {
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-section-title);
		line-height: var(--text-section-title--line-height);
	}
	.agent-list {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.agent {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		padding: 1rem;
	}
	.agent-summary {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
	}
	.agent-name {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.agent-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
</style>
