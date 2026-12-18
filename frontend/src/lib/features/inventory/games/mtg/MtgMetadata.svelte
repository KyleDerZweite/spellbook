<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { inventorySetColor } from '#lib/mtg/inventory-view.ts';
	import { mtgMetadataLabel } from './format.ts';

	let {
		kind,
		value,
		href,
		onFilter
	}: {
		item?: unknown;
		kind: 'set' | 'finish' | 'condition';
		value: string;
		href: string;
		onFilter: (event: MouseEvent, kind: 'set' | 'finish' | 'condition', value: string) => void;
	} = $props();
</script>

<a
	class="metadata-link"
	{href}
	onclick={(event) => onFilter(event, kind, value)}
	aria-label={language.t(`inventory.filter.${kind}`, {
		value: mtgMetadataLabel(language, kind, value)
	})}
>
	<span
		class="metadata-frame"
		data-finish={kind === 'finish' ? value : undefined}
		data-condition={kind === 'condition' ? value : undefined}
		style={kind === 'set' ? `--metadata-color: ${inventorySetColor(value)}` : undefined}
	>
		{mtgMetadataLabel(language, kind, value)}
	</span>
</a>

<style>
	.metadata-link {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 44px;
		min-height: 44px;
		border-radius: 0.25rem;
	}
	.metadata-link:hover .metadata-frame {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	.metadata-link:focus-visible {
		outline: 2px solid var(--color-text-secondary);
		outline-offset: 2px;
	}
	.metadata-frame {
		--metadata-color: var(--color-text-muted);
		display: inline-flex;
		align-items: center;
		border: 1px solid color-mix(in srgb, var(--metadata-color) 12%, transparent);
		background: color-mix(in srgb, var(--metadata-color) 16%, transparent);
		border-radius: 0.25rem;
		padding: 0.125rem 0.375rem;
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		white-space: nowrap;
	}
	.metadata-frame[data-finish='foil'],
	.metadata-frame[data-condition='HP'] {
		--metadata-color: var(--color-violet);
	}
	.metadata-frame[data-condition='NM'] {
		--metadata-color: var(--color-success);
	}
	.metadata-frame[data-condition='LP'] {
		--metadata-color: var(--color-info);
	}
	.metadata-frame[data-condition='MP'] {
		--metadata-color: var(--color-warning);
	}
	.metadata-frame[data-condition='DMG'] {
		--metadata-color: var(--color-error);
	}
</style>
