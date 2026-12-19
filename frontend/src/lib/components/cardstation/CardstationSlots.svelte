<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import type { MessageKey } from '#lib/i18n/messages.ts';
	import {
		CARDSTATION_SLOTS,
		cardstationPhaseKey,
		slotPosition,
		slotPredicates
	} from '#lib/mtg/cardstation.ts';
	import type { CardstationDeviceSnapshot } from '@spellbook/contracts/cardstation-relay.ts';
	import type { SortPredicate } from '@spellbook/contracts/cardstation-sort-rule.ts';

	let { snapshot }: { snapshot: CardstationDeviceSnapshot } = $props();
	const language = useLanguage();

	const slots = $derived(
		CARDSTATION_SLOTS.map((slot) => ({
			slot,
			state: snapshot.slots.find((entry) => entry.slot === slot) ?? null,
			predicates: slotPredicates(snapshot.activeRule, slot),
			reject: snapshot.activeRule?.fallbackSlot === slot,
			position: slotPosition(slot)
		}))
	);

	function valueLabel(predicate: SortPredicate, value: string): string {
		if (predicate.field === 'printedColor')
			return language.t(`color.${value[0].toUpperCase()}${value.slice(1)}` as MessageKey);
		if (predicate.field === 'rarity') return language.t(`rarity.${value}` as MessageKey);
		return value.toUpperCase();
	}
	const phaseLabel = (phase: string) => {
		const key = cardstationPhaseKey(phase);
		return key ? language.t(key) : phase;
	};
	const ruleText = (group: SortPredicate[]) =>
		group
			.map((predicate) => predicate.oneOf.map((value) => valueLabel(predicate, value)).join(', '))
			.join(' + ');
</script>

<section class="ring" aria-label={language.t('cardstation.slots')}>
	<div class="hub" aria-hidden="true">
		<strong>{language.t('cardstation.hub')}</strong>
		<span>{phaseLabel(snapshot.phase)}</span>
	</div>
	<ol>
		{#each slots as { slot, state, predicates, reject, position } (slot)}
			<li
				style:--x={`${position.x}%`}
				style:--y={`${position.y}%`}
				class:unavailable={state && !state.available}
				class:stale={state?.stale}
			>
				<h3>{language.t('cardstation.slot', { slot })}</h3>
				{#if state?.label}<p class="label">{state.label}</p>{/if}
				<p>{state?.boxName ?? language.t('cardstation.slotUnlinked')}</p>
				<p>
					{language.t(
						language.plural(state?.cardCount ?? 0) === 'one' ? 'cards.one' : 'cards.other',
						{ count: language.number(state?.cardCount ?? 0) }
					)}
				</p>
				<p class="badges">
					{#if state}
						<span class="badge">
							{language.t(
								state.available ? 'cardstation.slotAvailable' : 'cardstation.slotUnavailable'
							)}
						</span>
						{#if state.stale}<span class="badge warn">
								{language.t('cardstation.slotStale')}
							</span>{/if}
					{/if}
					{#if reject}<span class="badge">{language.t('cardstation.slotReject')}</span>{/if}
				</p>
				{#each predicates as group, index (index)}
					<p class="rule">{language.t('cardstation.slotRule', { rule: ruleText(group) })}</p>
				{/each}
			</li>
		{/each}
	</ol>
</section>

<style>
	.ring {
		position: relative;
		width: min(100%, 52rem);
		aspect-ratio: 1;
		margin-inline: auto;
	}
	.hub {
		position: absolute;
		inset: 50% auto auto 50%;
		translate: -50% -50%;
		display: grid;
		place-items: center;
		width: 9rem;
		aspect-ratio: 1;
		border: 2px solid var(--color-text-secondary);
		border-radius: 50%;
		text-align: center;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		position: absolute;
		left: var(--x);
		top: var(--y);
		translate: -50% -50%;
		width: 11rem;
		padding: 0.5rem;
		border: 1px solid var(--color-text-secondary);
		border-radius: 0.5rem;
		background: var(--color-surface, transparent);
		font-size: 0.875rem;
	}
	li.unavailable {
		opacity: 0.65;
	}
	li.stale {
		border-style: dashed;
	}
	h3 {
		font-weight: 600;
	}
	.label {
		font-weight: 500;
	}
	.badges {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
	}
	.badge {
		border: 1px solid currentColor;
		border-radius: 999px;
		padding-inline: 0.4rem;
		font-size: 0.75rem;
	}
	.warn {
		font-weight: 600;
	}
	.rule {
		overflow-wrap: anywhere;
	}
	@media (max-width: 760px) {
		.ring {
			aspect-ratio: auto;
		}
		.hub {
			position: static;
			translate: none;
			margin: 0 auto 1rem;
		}
		ol {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
			gap: 0.5rem;
		}
		li {
			position: static;
			translate: none;
			width: auto;
		}
	}
</style>
