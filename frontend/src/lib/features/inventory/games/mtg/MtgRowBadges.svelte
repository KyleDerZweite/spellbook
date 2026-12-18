<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { isNewInventoryEntry } from '#lib/mtg/inventory-view.ts';
	import type { MtgItem } from './model.ts';

	let { item, asOf }: { item: MtgItem; asOf: Date } = $props();
	const addedDate = $derived(
		new Intl.DateTimeFormat(language.locale, { dateStyle: 'medium', timeZone: 'UTC' })
	);
</script>

{#if isNewInventoryEntry(item.createdAt, asOf)}<span
		class="new-entry"
		id={`inventory-new-${item.id}`}
		title={language.t('message.Added.p0.UTC.New.until.the.end.of.this.UTC.date', {
			p0: String(addedDate.format(item.createdAt))
		})}
	>
		{language.t('ui.New')}<span class="sr-only">
			{language.t('sentence.entry.added.p0.UTC.marked.new.until.the.end.of.this.UTC.date', {
				p0: String(addedDate.format(item.createdAt))
			})}
		</span>
	</span>{/if}

<style>
	.new-entry {
		border: 1px solid transparent;
		background: color-mix(in srgb, var(--color-info) 15%, transparent);
		border-radius: 0.25rem;
		padding: 0.125rem 0.375rem;
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
</style>
