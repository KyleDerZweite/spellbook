<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '$app/forms';
	import type { DeckDiscoveryItem } from '@spellbook/contracts/reference-decks.ts';
	import { cachedCardImage, cardImageSrc } from '#lib/cards/card-image.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import ColorIdentityPips from '#lib/components/cards/ColorIdentityPips.svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import { safeHttpUrl } from '#lib/decks/discovery-query.ts';
	import { useLanguage } from '#lib/i18n/context.ts';
	import { formatValueEUR } from '#lib/valuation/money.ts';
	import { discoveryFormatLabel } from './superbrew-discovery-model.ts';

	let {
		deck,
		demo,
		copyingDeckId,
		enhanceCopy
	}: {
		deck: DeckDiscoveryItem;
		demo: boolean;
		copyingDeckId: string | null;
		enhanceCopy: (deckId: string) => SubmitFunction;
	} = $props();

	const language = useLanguage();
	const externalSourceUrl = $derived(safeHttpUrl(deck.sourceUrl));

	function missingCostText(): string {
		if (deck.missingCards === 0) return formatValueEUR('0.00', language.locale);
		if (deck.missingValue.coveredQuantity === 0) {
			return language.t('deckDiscovery.missingCostUnknown');
		}
		return formatValueEUR(deck.missingValue.coveredValue, language.locale);
	}
</script>

<li class="discovery-card">
	<div class="card-header">
		{#if deck.coverImageUri}
			<img
				class="card-cover"
				src={cardImageSrc(deck.coverImageUri)}
				alt=""
				width="72"
				height="52"
				loading="lazy"
				{@attach cachedCardImage(deck.coverImageUri)}
			/>
		{:else}
			<div class="card-cover card-cover-placeholder" aria-hidden="true"></div>
		{/if}
		<div class="card-title-group">
			<h3 class="card-name" title={deck.name}>{deck.name}</h3>
			<div class="card-badges">
				<span class="badge format-badge">{discoveryFormatLabel(deck.format)}</span>
				<ColorIdentityPips colors={deck.colorIdentity ?? []} />
				{#if deck.archetype && deck.archetype.toLowerCase() !== deck.name.toLowerCase()}
					<span class="badge">{deck.archetype}</span>
				{/if}
				{#if deck.metaShare !== null}
					<span class="badge">
						{language.t('deckDiscovery.metaShare', {
							share: deck.metaShare.toLocaleString(language.locale, {
								maximumFractionDigits: 1
							})
						})}
					</span>
				{/if}
				<span class="badge source-badge">{deck.source}</span>
			</div>
		</div>
	</div>

	<div class="ownership-block">
		<div class="ownership-row">
			<span class="ownership-text">
				{language.t('deckDiscovery.ownedSummary', {
					owned: language.number(deck.ownedCards),
					total: language.number(deck.cardCount),
					percent: deck.ownershipPercent.toLocaleString(language.locale, {
						maximumFractionDigits: 1
					})
				})}
			</span>
			<span class="missing-text" class:complete={deck.missingCards === 0}>
				{deck.missingCards === 0
					? language.t('deckDiscovery.completeOwned')
					: language.t(`deckDiscovery.missingCount.${language.plural(deck.missingCards)}`, {
							count: language.number(deck.missingCards)
						})}
			</span>
		</div>
		<div
			class="ownership-bar"
			role="progressbar"
			aria-valuenow={deck.ownershipPercent}
			aria-valuemin={0}
			aria-valuemax={100}
			aria-label={language.t('deckDiscovery.ownedSummary', {
				owned: language.number(deck.ownedCards),
				total: language.number(deck.cardCount),
				percent: deck.ownershipPercent.toLocaleString(language.locale, {
					maximumFractionDigits: 1
				})
			})}
		>
			<span
				class="ownership-bar-fill"
				style={`width: ${Math.max(0, Math.min(100, deck.ownershipPercent))}%`}
			></span>
		</div>
	</div>

	<div class="cost-block">
		<div class="cost-row">
			<span class="cost-label">{language.t('deckDiscovery.missingCostLabel')}</span>
			<strong class="cost-amount">{missingCostText()}</strong>
		</div>
		{#if deck.missingCards > 0 && !deck.missingValue.complete}
			<p class="price-coverage-warning">
				{deck.missingValue.coveredQuantity === 0
					? language.t('deckDiscovery.priceCoverageUnknown', {
							total: language.number(deck.missingValue.totalQuantity)
						})
					: language.t('deckDiscovery.priceCoverageIncomplete', {
							covered: language.number(deck.missingValue.coveredQuantity),
							total: language.number(deck.missingValue.totalQuantity)
						})}
			</p>
		{/if}
	</div>

	<div class="card-footer">
		<form
			method="POST"
			action="?/copyReferenceDeck"
			use:enhance={enhanceCopy(deck.id)}
			class="copy-form"
		>
			<input type="hidden" name="referenceDeckId" value={deck.id} />
			<Button type="submit" variant="default" disabled={demo || copyingDeckId !== null}>
				<Plus size={16} aria-hidden="true" />{demo
					? language.t('demo.disabled')
					: copyingDeckId === deck.id
						? language.t('deckDiscovery.addingToLibrary')
						: language.t('deckDiscovery.addToLibrary')}
			</Button>
		</form>
		{#if externalSourceUrl}
			<a class="source-link" href={externalSourceUrl} target="_blank" rel="noopener noreferrer">
				{language.t('deckDiscovery.sourceLink')}
			</a>
		{/if}
	</div>
</li>

<style>
	.discovery-card {
		display: flex;
		flex-direction: column;
		gap: var(--space-toolbar-group, 0.75rem);
		padding: var(--space-page-margin, 1rem);
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		min-width: 0;
	}
	.card-header {
		display: flex;
		gap: var(--space-toolbar-group, 0.75rem);
		align-items: flex-start;
		min-width: 0;
	}
	.card-cover {
		width: 4.5rem;
		height: 3.25rem;
		object-fit: cover;
		border-radius: 0.375rem;
		flex-shrink: 0;
		background: var(--color-surface-elevated, var(--color-background));
		border: 1px solid var(--color-border);
	}
	.card-cover-placeholder {
		background: linear-gradient(
			135deg,
			color-mix(in srgb, var(--color-accent) 16%, transparent),
			var(--color-background)
		);
	}
	.card-title-group {
		min-width: 0;
		flex: 1;
	}
	.card-name {
		margin: 0;
		font-family: var(--font-body);
		font-weight: 600;
		font-size: var(--text-section-title);
		line-height: 1.3;
		font-weight: 400;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.card-badges {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-control-inline, 0.25rem);
		margin-top: 0.25rem;
	}
	.badge {
		display: inline-flex;
		align-items: center;
		padding: 0.125rem 0.5rem;
		border-radius: 999px;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
		background: var(--color-background);
		border: 1px solid var(--color-border);
	}
	.format-badge {
		color: var(--color-text-primary);
		font-weight: 500;
	}
	.ownership-block {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
	}
	.ownership-row {
		display: flex;
		justify-content: space-between;
		gap: var(--space-control-gap, 0.5rem);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-variant-numeric: tabular-nums;
	}
	.ownership-text {
		color: var(--color-text-primary);
		font-weight: 500;
	}
	.missing-text {
		color: var(--color-text-secondary);
	}
	.missing-text.complete {
		color: var(--color-success, var(--color-accent));
		font-weight: 500;
	}
	.ownership-bar {
		height: 4px;
		border-radius: 999px;
		background: var(--color-border);
		overflow: hidden;
	}
	.ownership-bar-fill {
		display: block;
		height: 100%;
		background: var(--color-accent);
	}
	.cost-block {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		padding-top: var(--space-control-gap, 0.5rem);
		border-top: 1px solid var(--color-border);
	}
	.cost-row {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--space-control-gap, 0.5rem);
	}
	.cost-label {
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-text-secondary);
	}
	.cost-amount {
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
		font-variant-numeric: tabular-nums;
	}
	.price-coverage-warning {
		margin: 0;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		color: var(--color-warning);
	}
	.card-footer {
		margin-top: auto;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-control-gap, 0.5rem);
		padding-top: var(--space-control-gap, 0.5rem);
	}
	.copy-form {
		display: inline-flex;
	}
	.source-link {
		display: inline-flex;
		align-items: center;
		min-height: var(--target-min, 2.75rem);
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
		color: var(--color-text-secondary);
	}
</style>
