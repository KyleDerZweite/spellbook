<script lang="ts">
	import { Tooltip } from 'bits-ui';
	import type { Snippet } from 'svelte';

	const variants = {
		ghost: 'btn-ghost',
		primary: 'btn-primary',
		secondary: 'btn-secondary',
		destructive: 'btn-destructive'
	};

	let {
		label,
		tooltip = label,
		open = $bindable(false),
		keepOpenOnClick = false,
		variant = 'ghost',
		href,
		download,
		disabled = false,
		side = 'bottom',
		align = 'center',
		onclick,
		children
	}: {
		label: string;
		tooltip?: string;
		open?: boolean;
		keepOpenOnClick?: boolean;
		variant?: keyof typeof variants;
		href?: string;
		download?: boolean | string;
		disabled?: boolean;
		side?: 'top' | 'bottom' | 'left' | 'right';
		align?: 'start' | 'center' | 'end';
		onclick?: (event: MouseEvent & { currentTarget: HTMLElement }) => void;
		children: Snippet;
	} = $props();

	const className = $derived(['btn', 'btn-icon', variants[variant]]);
</script>

<Tooltip.Provider delayDuration={150}>
	<Tooltip.Root bind:open disableCloseOnTriggerClick={keepOpenOnClick}>
		<Tooltip.Trigger {disabled} onclick={disabled ? undefined : onclick}>
			{#snippet child({ props })}
				{#if href}
					{@const { type: _type, disabled: _disabled, ...linkProps } = props}
					<a
						{...linkProps}
						class={className}
						aria-label={label}
						href={disabled ? undefined : href}
						download={download === true ? '' : download || undefined}
						aria-disabled={disabled || undefined}
						role={disabled ? 'link' : undefined}
						tabindex={disabled ? -1 : undefined}
					>
						{@render children()}
					</a>
				{:else}
					<button {...props} class={className} type="button" aria-label={label} {disabled}>
						{@render children()}
					</button>
				{/if}
			{/snippet}
		</Tooltip.Trigger>
		<Tooltip.Portal>
			<Tooltip.Content
				role="tooltip"
				{side}
				{align}
				sideOffset={6}
				collisionPadding={12}
				class="surface-menu z-[110] max-w-[min(16rem,calc(100vw-1.5rem))] rounded-md px-2.5 py-1.5 text-xs font-medium text-text-primary"
			>
				{tooltip}
			</Tooltip.Content>
		</Tooltip.Portal>
	</Tooltip.Root>
</Tooltip.Provider>
