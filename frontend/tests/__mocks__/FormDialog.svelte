<script lang="ts">
	import type { Snippet } from 'svelte';
	// Server rendering skips bits-ui portals; unit tests render dialog content inline.
	let { title, children }: { title: string; children: Snippet } = $props();
</script>

<section aria-label={title}>{@render children()}</section>
