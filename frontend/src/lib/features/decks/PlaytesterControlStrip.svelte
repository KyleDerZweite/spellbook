<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import type { MessageKey } from '#lib/i18n/messages.ts';
	import Button from '#lib/components/ui/button/Button.svelte';
	import type { PlaytestAction, PlaytestCounters, PlaytestState } from '#lib/decks/playtest.ts';

	let {
		game,
		dispatch,
		onDrawOne,
		onMulligan,
		onReset
	}: {
		game: PlaytestState;
		dispatch: (action: PlaytestAction, announcement?: string) => void;
		onDrawOne: () => void;
		onMulligan: () => void;
		onReset: () => void;
	} = $props();

	const language = useLanguage();
	const playerCounters: readonly { key: keyof PlaytestCounters; labelKey: MessageKey }[] = [
		{ key: 'poison', labelKey: 'playtest.counter.poison' },
		{ key: 'storm', labelKey: 'playtest.counter.storm' },
		{ key: 'energy', labelKey: 'playtest.counter.energy' }
	];
</script>

<section class="control-strip" aria-label={language.t('playtest.title')}>
	<div class="tracker-group">
		<div class="tracker-pill">
			<span class="tracker-label">{language.t('playtest.turn')}</span>
			<button
				type="button"
				class="step-btn"
				aria-label={language.t('playtest.decreaseTurn')}
				disabled={game.turn <= 1}
				onclick={() => dispatch({ type: 'adjustTurn', delta: -1 })}
			>
				-
			</button>
			<strong class="tracker-value">{game.turn}</strong>
			<button
				type="button"
				class="step-btn"
				aria-label={language.t('playtest.increaseTurn')}
				onclick={() => dispatch({ type: 'adjustTurn', delta: 1 })}
			>
				+
			</button>
			<Button size="sm" variant="secondary" onclick={() => dispatch({ type: 'nextTurn' })}>
				{language.t('playtest.nextTurn')}
			</Button>
		</div>

		<div class="tracker-pill">
			<span class="tracker-label">{language.t('playtest.life')}</span>
			<button
				type="button"
				class="step-btn"
				aria-label={`${language.t('playtest.decreaseLife')} 5`}
				onclick={() => dispatch({ type: 'adjustLife', delta: -5 })}
			>
				-5
			</button>
			<button
				type="button"
				class="step-btn"
				aria-label={language.t('playtest.decreaseLife')}
				onclick={() => dispatch({ type: 'adjustLife', delta: -1 })}
			>
				-1
			</button>
			<strong class="tracker-value life-value">{game.life}</strong>
			<button
				type="button"
				class="step-btn"
				aria-label={language.t('playtest.increaseLife')}
				onclick={() => dispatch({ type: 'adjustLife', delta: 1 })}
			>
				+1
			</button>
			<button
				type="button"
				class="step-btn"
				aria-label={`${language.t('playtest.increaseLife')} 5`}
				onclick={() => dispatch({ type: 'adjustLife', delta: 5 })}
			>
				+5
			</button>
		</div>

		{#each playerCounters as item (item.key)}
			{@const label = language.t(item.labelKey)}
			<div class="tracker-pill compact-counter">
				<span class="tracker-label">{label}</span>
				<button
					type="button"
					class="step-btn"
					aria-label={language.t('playtest.counter.decrease', { counter: label })}
					disabled={game.counters[item.key] <= 0}
					onclick={() => dispatch({ type: 'adjustPlayerCounter', counter: item.key, delta: -1 })}
				>
					-
				</button>
				<strong class="tracker-value">{game.counters[item.key]}</strong>
				<button
					type="button"
					class="step-btn"
					aria-label={language.t('playtest.counter.increase', { counter: label })}
					onclick={() => dispatch({ type: 'adjustPlayerCounter', counter: item.key, delta: 1 })}
				>
					+
				</button>
			</div>
		{/each}
	</div>

	<div class="quick-actions">
		<Button size="sm" disabled={game.zones.library.length === 0} onclick={onDrawOne}>
			{language.t('playtest.draw')}
		</Button>
		<Button
			size="sm"
			variant="secondary"
			disabled={game.zones.library.length < 2}
			onclick={() => dispatch({ type: 'shuffle' }, language.t('playtest.status.shuffled'))}
		>
			{language.t('playtest.shuffle')}
		</Button>
		<Button
			size="sm"
			variant="secondary"
			disabled={!game.zones.battlefield.some((c) => c.tapped)}
			onclick={() => dispatch({ type: 'untapAll' }, language.t('playtest.status.untappedAll'))}
		>
			{language.t('playtest.untapAll')}
		</Button>
		<Button size="sm" variant="secondary" onclick={onMulligan}>
			{language.t('playtest.mulligan')}
		</Button>
		<Button size="sm" variant="ghost" onclick={onReset}>
			{language.t('playtest.reset')}
		</Button>
	</div>
</section>

<style>
	.control-strip {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		padding: 0.75rem 1rem;
	}
	.tracker-group,
	.quick-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
	}
	.tracker-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.25rem 0.5rem;
		border-radius: 0.5rem;
		background: var(--color-card);
		border: 1px solid var(--color-border);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		font-variant-numeric: tabular-nums;
	}
	.tracker-label {
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.tracker-value {
		min-width: 1.5rem;
		text-align: center;
		font-weight: 600;
	}
	.life-value {
		color: var(--color-accent);
		font-size: var(--text-body);
	}
	.step-btn {
		min-width: 1.6rem;
		height: 1.6rem;
		padding: 0 0.35rem;
		border-radius: 0.35rem;
		border: 1px solid var(--color-border);
		background: var(--color-surface);
		color: var(--color-text-primary);
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
		cursor: pointer;
	}
	.step-btn:hover:not(:disabled) {
		background: var(--color-muted);
	}
	.step-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
</style>
