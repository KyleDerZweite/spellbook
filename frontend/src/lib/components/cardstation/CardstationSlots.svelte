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
		CARDSTATION_SLOTS.map((slot) => {
			const state = snapshot.slots.find((entry) => entry.slot === slot) ?? null;
			const reject = snapshot.activeRule?.fallbackSlot === slot;
			// At most one status tag per slot: stale beats unavailable beats reject.
			const tag = state?.stale
				? 'stale'
				: state && !state.available
					? 'unavailable'
					: reject
						? 'reject'
						: null;
			return {
				slot,
				state,
				predicates: slotPredicates(snapshot.activeRule, slot),
				position: slotPosition(slot),
				tag
			};
		})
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
		{#each slots as { slot, state, predicates, tag, position } (slot)}
			<li
				style:--x={`${position.x}%`}
				style:--y={`${position.y}%`}
				class:unavailable={state && !state.available}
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
				{#if tag}
					<p class="badges">
						<span class="slot-tag" class:warn={tag === 'stale'} class:bad={tag === 'unavailable'}>
							<span class="slot-tag-dot" aria-hidden="true"></span>
							{language.t(
								tag === 'stale'
									? 'cardstation.slotStale'
									: tag === 'unavailable'
										? 'cardstation.slotUnavailable'
										: 'cardstation.slotReject'
							)}
						</span>
					</p>
				{/if}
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
		width: min(100%, 44rem);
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
		border: 2px solid var(--color-border-strong);
		border-radius: 50%;
		background: var(--color-surface);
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
		padding: 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: var(--radius-card);
		background: var(--color-card);
		font-size: 0.875rem;
	}
	li.unavailable {
		color: var(--color-text-secondary);
	}
	li.unavailable h3 {
		color: var(--color-text-primary);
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
	.slot-tag {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		min-height: 22px;
		padding: 0 0.45rem;
		border: 1px solid var(--color-border);
		border-radius: 0.3rem;
		background: var(--color-surface);
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--color-text-secondary);
	}
	.slot-tag-dot {
		width: 0.4rem;
		height: 0.4rem;
		border-radius: 999px;
		background: currentColor;
	}
	.slot-tag.warn {
		color: var(--color-warning);
	}
	.slot-tag.bad {
		color: var(--color-destructive);
	}
	.rule {
		overflow-wrap: anywhere;
	}
	@media (max-width: 1000px) {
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
