<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import Download from '@lucide/svelte/icons/download';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Play from '@lucide/svelte/icons/play';
	import Plus from '@lucide/svelte/icons/plus';
	import Printer from '@lucide/svelte/icons/printer';
	import Trash from '@lucide/svelte/icons/trash';
	import Upload from '@lucide/svelte/icons/upload';
	import TooltipButton from '#lib/components/ui/tooltip/TooltipButton.svelte';
	import Button from '#lib/components/ui/button/Button.svelte';
	import ColorIdentityPips from '#lib/components/cards/ColorIdentityPips.svelte';
	import WorkspaceHeader from '#lib/components/layout/WorkspaceHeader.svelte';
	import ActionMenu from '#lib/components/ui/menu/ActionMenu.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const selectedDeck = $derived(controller.selectedDeck);
	const colorIdentity = $derived.by(() => {
		const documents = controller.savedDecks.deckDocuments ?? {};
		const commanders = controller.deckCards.filter(
			(card) => card.role === 'commander' || card.role === 'companion'
		);
		const pool = commanders.length > 0 ? commanders : controller.deckCards;
		const codes = new Set<string>();
		for (const card of pool) {
			for (const code of documents[card.catalogCardId]?.color_identity ?? []) codes.add(code);
		}
		return [...codes];
	});

	function exportItem(label: string, href: string) {
		const item = controller.exportAction(label, href);
		if (item.state === 'disabled') return { label, icon: exportIcon, disabled: true };
		if (item.state === 'warning')
			return { label: item.label, icon: exportIcon, onSelect: item.onSelect };
		return { label: item.label, icon: exportIcon, href: item.href, download: true };
	}
</script>

{#snippet addIcon()}<Plus size={16} aria-hidden="true" class="shrink-0" />{/snippet}
{#snippet editIcon()}<Pencil size={16} aria-hidden="true" class="shrink-0" />{/snippet}
{#snippet importIcon()}<Upload size={16} aria-hidden="true" class="shrink-0" />{/snippet}
{#snippet exportIcon()}<Download size={16} aria-hidden="true" class="shrink-0" />{/snippet}
{#snippet externalIcon()}<ExternalLink size={16} aria-hidden="true" class="shrink-0" />{/snippet}
{#snippet printIcon()}<Printer size={16} aria-hidden="true" class="shrink-0" />{/snippet}
{#snippet deleteIcon()}<Trash size={16} aria-hidden="true" class="shrink-0" />{/snippet}

<WorkspaceHeader title={selectedDeck?.name ?? language.t('ui.Decks')}>
	{#snippet metadata()}
		{#if selectedDeck}<a href={controller.allDecksHref()}>{language.t('ui.All.decks')}</a>
			<p class="deck-format">
				{selectedDeck.format}<ColorIdentityPips colors={colorIdentity} />
			</p>{/if}
	{/snippet}
	{#snippet actions()}
		<div class="deck-picker">
			{#if selectedDeck}
				<Button
					href={`/mtg/decks/${selectedDeck.id}/playtest`}
					disabled={controller.data.demoDeckChanged}
				>
					<Play size={16} aria-hidden="true" />
					{language.t('playtest.title')}
				</Button>
				<TooltipButton
					label={language.t('ui.Edit.details')}
					onclick={() => controller.openEditor('details')}
				>
					<Pencil size={18} aria-hidden="true" />
				</TooltipButton>
				<TooltipButton
					label={language.t(controller.isDemo ? 'demo.importDisabled' : 'ui.Import.decklist')}
					disabled={controller.isDemo}
					onclick={() => controller.openEditor('import')}
				>
					<Upload size={18} aria-hidden="true" />
				</TooltipButton>
				<ActionMenu
					label={language.t('ui.Export')}
					items={[
						exportItem(language.t('ui.Export.Arena'), `/mtg/decks/${selectedDeck.id}/export`),
						exportItem(
							language.t('ui.Export.dck'),
							`/mtg/decks/${selectedDeck.id}/export?format=dck`
						),
						exportItem(
							language.t('ui.Export.dec'),
							`/mtg/decks/${selectedDeck.id}/export?format=dec`
						),
						exportItem(
							language.t('ui.Export.simple.text'),
							`/mtg/decks/${selectedDeck.id}/export?format=simple`
						),
						exportItem(
							language.t('ui.Export.CSV'),
							`/mtg/decks/${selectedDeck.id}/export?format=csv`
						),
						exportItem(
							language.t('ui.Export.Spellbook.JSON'),
							`/mtg/decks/${selectedDeck.id}/export?format=json`
						),
						{
							label: language.t('missingExport.action'),
							disabled: controller.data.demoAnalysisUnavailable,
							icon: exportIcon,
							onSelect: () => {
								controller.missingExportTrigger = controller.actionsTrigger;
								controller.missingExportOpen = true;
							}
						},
						{
							label: language.t('deck.phaseRs.action'),
							disabled: controller.data.demoDeckChanged,
							icon: externalIcon,
							onSelect: () => controller.openPhaseRsDialog(selectedDeck.id)
						},
						{
							label: language.t('ui.Print.deck'),
							disabled: controller.data.demoDeckChanged,
							icon: printIcon,
							href: `/mtg/decks/${selectedDeck.id}/print`
						},
						{
							label: language.t('ui.Print.card.sheet.A4'),
							disabled: controller.data.demoDeckChanged,
							icon: printIcon,
							href: `/mtg/decks/${selectedDeck.id}/print/cards`
						}
					]}
					onCloseAutoFocus={(event) => {
						if (controller.missingExportOpen || controller.phaseRsOpen || controller.pendingExport)
							event.preventDefault();
					}}
				>
					{#snippet trigger()}<Download size={16} aria-hidden="true" class="shrink-0" />{/snippet}
				</ActionMenu>
				<ActionMenu
					label={language.t('ui.Deck.actions')}
					iconOnly
					bind:triggerRef={controller.actionsTrigger}
					items={[
						{
							label: language.t('ui.New.deck'),
							icon: addIcon,
							onSelect: () => controller.openEditor('create')
						},
						{
							label: language.t('ui.Delete.deck'),
							icon: deleteIcon,
							destructive: true,
							onSelect: () => controller.openEditor('delete')
						}
					]}
					onCloseAutoFocus={(event) => {
						if (controller.createOpen || controller.deleteOpen) event.preventDefault();
					}}
				>
					{#snippet trigger()}<Ellipsis size={20} aria-hidden="true" />{/snippet}
				</ActionMenu>
			{/if}
			{#if !selectedDeck}{#if controller.isDemo}<p>
						{language.t('demo.importDisabled')}
					</p>{:else}<TooltipButton label={language.t('ui.Import.deck')} href="/mtg/decks/import">
						<Upload size={18} aria-hidden="true" />
					</TooltipButton>{/if}<TooltipButton
					label={language.t('ui.New.deck')}
					variant="primary"
					href={controller.flowHref('create')}
					onclick={controller.openCreate}
					disabled={controller.busy || controller.deletedTarget}
				>
					<Plus size={18} aria-hidden="true" />
				</TooltipButton>{/if}
		</div>
	{/snippet}
</WorkspaceHeader>

<style>
	.deck-picker {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0.5rem;
	}
	.deck-format {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		color: var(--color-text-secondary);
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		margin-top: 0.25rem;
	}
</style>
