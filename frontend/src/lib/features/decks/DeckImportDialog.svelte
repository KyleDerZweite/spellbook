<script lang="ts">
	import { enhance } from '$app/forms';
	import { useLanguage } from '#lib/i18n/context.ts';
	import { localizeLegalityWarning } from '#lib/i18n/presentation.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import Button from '#lib/components/ui/button/Button.svelte';
	import DeckDialog from '#lib/components/decks/DeckDialog.svelte';
	import DeckFormError from './DeckFormError.svelte';
	import type { DeckPageController } from './deck-page-controller.svelte.ts';

	let { controller }: { controller: DeckPageController } = $props();
	const language = useLanguage();
	const selectedDeck = $derived(controller.selectedDeck);
	const preview = $derived(controller.preview);
</script>

{#if selectedDeck}
	<DeckDialog
		title={language.t('ui.Import.decklist')}
		native={!controller.isDemo && controller.data.flow === 'import'}
		pending={controller.busy}
		cancelHref={controller.flowHref()}
		variant="import"
		description={language.t(
			'ui.Paste.or.upload.Arena.text.simple.text.Spellbook.CSV.or.JSON.v1.Imports.add.quantities.to.this.Deck.and.retain.its.details'
		)}
		returnFocus={controller.actionsTrigger}
		bind:open={controller.importOpen}
	>
		<form
			method="POST"
			action={controller.action('previewImport')}
			enctype="multipart/form-data"
			use:enhance={controller.save}
			class="form-stack"
		>
			<input
				type="hidden"
				name="requestId"
				value={controller.importRequestId || controller.data.requestId}
			/>
			<input type="hidden" name="deckId" value={selectedDeck.id} /><label
				class="label"
				for="import-text"
			>
				{language.t('ui.Decklist')}
			</label><textarea
				id="import-text"
				name="text"
				class="input decklist-input"
				rows="9"
				maxlength="100000"
				bind:value={controller.importText}
				placeholder={"Commander\n1 Atraxa, Praetors' Voice\n\nDeck\n1 Sol Ring\n10 Forest"}
			></textarea>
			<label class="label" for="import-file">
				{language.t('ui.Or.upload.a.UTF.8.file')}
			</label>
			<input
				id="import-file"
				type="file"
				name="file"
				accept=".txt,.dec,.dck,.csv,.json,text/plain,text/csv,application/json"
			/>
			<p>
				{language.t(
					'ui.Maximum.100.000.characters.400.000.file.bytes.and.1.000.card.records.Simple.text.loses.printing.choices.and.roles'
				)}
			</p>
			<a href="/mtg/decks/import">{language.t('ui.Import.as.a.complete.new.Deck')}</a>
			<Button
				type="submit"
				variant="secondary"
				disabled={controller.busy || controller.deletedTarget}
			>
				{controller.busy ? 'Working...' : language.t('ui.Preview.import')}
			</Button>
		</form>
		<DeckFormError {controller} />
		{#if !controller.saveError && controller.form?.message}<p role="status" class="notice">
				{language.message(controller.form.message)}
			</p>{/if}
		{#if preview && controller.form?.importText === controller.importText.trim()}
			<div class="import-preview" aria-live="polite">
				<p>
					{language.t('sentence.p0.cards.matched.for.import', {
						p0: String(controller.importableCount)
					})}
				</p>
				{#if preview.unresolved.length || preview.ambiguous.length}<p class="warning">
						{language.t('ui.Resolve.every.record.before.importing.Edit.the.list.and.preview.again')}
					</p>{/if}
				<ul>
					{#each preview.unresolved as item}<li>
							<code>{item.line.raw}</code>: {item.reason}
						</li>{/each}{#each preview.ambiguous as item}<li>
							<code>{item.line.raw}</code>{language.t(
								'ui.Multiple.matches.Add.a.set.code.and.collector.number'
							)}
						</li>{/each}
				</ul>
				{#if preview.resolved.some(({ line }) => line.role === 'maybeboard')}<p class="warning">
						{language.t(
							'ui.Maybeboard.is.unsupported.Move.these.cards.into.a.supported.Deck.section.before.importing'
						)}
					</p>{/if}
				<details>
					<summary>{language.t('ui.Matched.cards')}</summary>
					<ul>
						{#each preview.resolved.filter(({ line }) => line.role !== 'maybeboard') as item}<li>
								{item.line.quantity}
								{item.card.name} · {language.t(`role.${item.line.role}`)}
							</li>{/each}
					</ul>
				</details>
				{#if preview.warnings.length}<details open>
						<summary>{language.t('ui.Format.warnings.for.imported.cards')}</summary>
						<ul>
							{#each preview.warnings as warning}<li>
									{localizeLegalityWarning(language.locale, warning)}
								</li>{/each}
						</ul>
					</details>{/if}
				<form
					method="POST"
					action={controller.action('commitImport')}
					use:enhance={controller.save}
				>
					<input
						type="hidden"
						name="requestId"
						value={controller.importRequestId || controller.data.requestId}
					/>
					<input type="hidden" name="deckId" value={selectedDeck.id} /><input
						type="hidden"
						name="text"
						value={controller.importText}
					/><Button
						type="submit"
						variant="default"
						disabled={controller.busy ||
							!controller.importableCount ||
							preview.unresolved.length > 0 ||
							preview.ambiguous.length > 0}
					>
						<Plus size={16} aria-hidden="true" class="shrink-0" />{language.t(
							`deck.import.add.${language.plural(controller.importableCount)}`,
							{
								count: language.number(controller.importableCount)
							}
						)}
					</Button>
				</form>
			</div>
		{/if}
	</DeckDialog>
{/if}

<style>
	.form-stack {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	.decklist-input {
		font-family: var(--font-mono);
	}
	.notice {
		display: flex;
		align-items: center;
		gap: 1rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
		padding: 0.75rem 0;
	}
	.import-preview {
		margin-top: 1rem;
		font-size: var(--text-meta);
		line-height: var(--text-meta--line-height);
	}
	.import-preview ul {
		padding-left: 1.25rem;
		line-height: 1.8;
	}
	summary {
		cursor: pointer;
	}
</style>
