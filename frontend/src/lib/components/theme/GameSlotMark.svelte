<script lang="ts">
	import type { GameSlotShape } from '#lib/theme/palette.ts';

	let {
		shape,
		size = 12
	}: {
		/** Fixed silhouette for a ramp slot; identical across every palette. */
		shape: GameSlotShape;
		size?: number;
	} = $props();

	const paths: Record<GameSlotShape, string> = {
		circle: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z',
		square: 'M3 3h18v18H3Z',
		triangle: 'M12 2.5 22 21H2Z',
		diamond: 'M12 1.5 22.5 12 12 22.5 1.5 12Z',
		cross: 'M9 2h6v7h7v6h-7v7H9v-7H2V9h7Z'
	};
</script>

<svg
	class="game-slot-mark"
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="currentColor"
	aria-hidden="true"
	focusable="false"
>
	<path d={paths[shape]} />
</svg>

<style>
	.game-slot-mark {
		flex: none;
	}
</style>
