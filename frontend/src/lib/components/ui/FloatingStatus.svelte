<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Transient status that floats above the page so showing or hiding it never shifts layout. */
	let { children }: { children: Snippet } = $props();
</script>

<div class="floating-status">{@render children()}</div>

<style>
	.floating-status {
		position: fixed;
		z-index: 30;
		left: 50%;
		bottom: calc(var(--app-bottom-nav-height, 0px) + var(--space-page-margin));
		transform: translateX(-50%);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-control-gap);
		max-width: calc(100vw - 2 * var(--space-page-margin));
		padding: 0.5rem 0.75rem;
		border: 1px solid var(--color-border);
		border-radius: 0.75rem;
		background: var(--color-background);
		box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
		color: var(--color-text-secondary);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
</style>
