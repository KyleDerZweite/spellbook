<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import {
		PLAYTEST_PHASES,
		type PlaytestAction,
		type PlaytestPhase,
		type PlaytestState
	} from '#lib/decks/playtest.ts';

	let {
		game,
		dispatch,
		phaseLabel
	}: {
		game: PlaytestState;
		dispatch: (action: PlaytestAction, announcement?: string) => void;
		phaseLabel: (phase: PlaytestPhase) => string;
	} = $props();

	const language = useLanguage();
</script>

<nav class="phase-bar" aria-label={language.t('playtest.phaseBarLabel')}>
	<button
		type="button"
		class="phase-step"
		aria-label={language.t('playtest.prevPhase')}
		disabled={game.turn === 1 && game.phase === PLAYTEST_PHASES[0]}
		onclick={() => dispatch({ type: 'stepPhase', direction: 'prev' })}
	>
		‹
	</button>
	<div class="phase-pills">
		{#each PLAYTEST_PHASES as phase (phase)}
			<button
				type="button"
				class={['phase-pill', game.phase === phase && 'active']}
				aria-pressed={game.phase === phase}
				onclick={() => dispatch({ type: 'setPhase', phase })}
			>
				{phaseLabel(phase)}
			</button>
		{/each}
	</div>
	<button
		type="button"
		class="phase-step"
		aria-label={language.t('playtest.nextPhase')}
		onclick={() => dispatch({ type: 'stepPhase', direction: 'next' })}
	>
		›
	</button>
</nav>

<style>
	.phase-bar {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		background: var(--color-surface);
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		padding: 0.5rem;
	}
	.phase-pills {
		display: grid;
		grid-template-columns: repeat(7, minmax(0, 1fr));
		gap: 0.35rem;
		flex: 1;
	}
	.phase-pill,
	.phase-step {
		border: 1px solid var(--color-border);
		background: var(--color-card);
		color: var(--color-text-secondary);
		border-radius: 0.5rem;
		padding: 0.45rem 0.5rem;
		font-size: var(--text-control);
		line-height: var(--text-control--line-height);
		font-weight: 500;
		cursor: pointer;
		transition:
			background-color 140ms ease,
			color 140ms ease,
			border-color 140ms ease;
	}
	.phase-step {
		min-width: 2.25rem;
		font-size: 1rem;
		line-height: 1;
	}
	.phase-pill:hover,
	.phase-step:hover:not(:disabled) {
		color: var(--color-text-primary);
		background: var(--color-muted);
	}
	.phase-step:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.phase-pill.active {
		background: var(--color-primary);
		color: var(--color-primary-foreground);
		border-color: var(--color-primary);
		font-weight: 600;
	}
	@media (max-width: 960px) {
		.phase-pills {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.phase-pill,
		.phase-step {
			animation: none;
			transition: none;
		}
	}
</style>
