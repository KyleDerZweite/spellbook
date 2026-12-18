<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import Upload from '@lucide/svelte/icons/upload';
	import FormDialog from '#lib/components/ui/dialog/FormDialog.svelte';
	import Select from '#lib/components/ui/select/Select.svelte';
	import {
		commitInventoryCsv,
		csvImportMaxCharacters,
		exceedsCommitLimit,
		previewRequestId,
		sameCsvImportInput,
		csvPreviewRows,
		previewInventoryCsv,
		resolvedCopies,
		type CsvImportCondition,
		type CsvImportFinish,
		type CsvImportInput,
		type CsvImportProfile,
		type InventoryCsvPreview
	} from '#lib/inventory/csv-import.ts';

	let {
		readOnly = false,
		onClose,
		onImported
	}: {
		readOnly?: boolean;
		onClose: () => void;
		onImported: () => Promise<void> | void;
	} = $props();

	const id = $props.id();
	const shownRows = 50;
	let text = $state('');
	let profile = $state<CsvImportProfile>('auto');
	let defaultFinish = $state<CsvImportFinish>('nonfoil');
	let defaultCondition = $state<CsvImportCondition>('NM');
	let preview = $state<{ input: CsvImportInput; result: InventoryCsvPreview } | null>(null);
	// One requestId per previewed input, kept across re-previews and failed commits so retries stay
	// idempotent. A changed input or a successful commit mints a new one.
	let requestId = $state('');
	let pending = $state<'preview' | 'commit' | null>(null);
	let error = $state('');

	const input = $derived<CsvImportInput>({ text, profile, defaultFinish, defaultCondition });
	const current = $derived(
		preview && sameCsvImportInput(preview.input, input) ? preview.result : null
	);
	const copies = $derived(current ? resolvedCopies(current) : 0);
	const tooManyRows = $derived(current ? exceedsCommitLimit(current) : false);
	const rows = $derived(current ? csvPreviewRows(current) : []);
	const profileLabels: Record<CsvImportProfile, () => string> = {
		auto: () => language.t('inventoryImport.profile.auto'),
		manabox: () => 'ManaBox',
		moxfield: () => 'Moxfield',
		archidekt: () => 'Archidekt',
		generic: () => language.t('inventoryImport.profile.generic')
	};
	const profileOptions = $derived(
		(Object.keys(profileLabels) as CsvImportProfile[]).map((value) => ({
			value,
			label: profileLabels[value]()
		}))
	);
	const finishOptions = $derived([
		{ value: 'nonfoil', label: language.t('notice.Nonfoil') },
		{ value: 'foil', label: language.t('notice.Foil') }
	]);
	const conditionLabels = {
		NM: 'ui.Near.Mint',
		LP: 'ui.Lightly.Played',
		MP: 'ui.Moderately.Played',
		HP: 'ui.Heavily.Played',
		DMG: 'ui.Damaged'
	} as const;
	const conditionOptions = $derived(
		(Object.keys(conditionLabels) as CsvImportCondition[]).map((value) => ({
			value,
			label: language.t(conditionLabels[value])
		}))
	);
	const statusLabels = {
		resolved: 'inventoryImport.status.resolved',
		ambiguous: 'inventoryImport.status.ambiguous',
		unresolved: 'inventoryImport.status.unresolved'
	} as const;

	async function chooseFile(event: Event & { currentTarget: HTMLInputElement }) {
		const input = event.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		const content = await file.text();
		if (content.length > csvImportMaxCharacters) {
			error = language.t('inventoryImport.tooLarge');
			input.value = '';
			return;
		}
		error = '';
		text = content;
	}

	async function runPreview() {
		if (!text.trim()) {
			error = language.t('inventoryImport.empty');
			return;
		}
		const submitted = { ...input };
		pending = 'preview';
		error = '';
		try {
			const result = await previewInventoryCsv(submitted);
			requestId = previewRequestId(preview && { input: preview.input, requestId }, submitted);
			preview = { input: submitted, result };
		} catch (cause) {
			error = cause instanceof Error ? cause.message : String(cause);
		} finally {
			pending = null;
		}
	}

	async function runCommit() {
		if (!current || !preview || readOnly || copies === 0 || tooManyRows) return;
		pending = 'commit';
		error = '';
		try {
			await commitInventoryCsv(preview.input, requestId);
			preview = null;
			requestId = '';
			await onImported();
			onClose();
		} catch (cause) {
			error = cause instanceof Error ? cause.message : String(cause);
		} finally {
			pending = null;
		}
	}
</script>

<FormDialog
	title={language.t('inventoryImport.title')}
	description={language.t('inventoryImport.description')}
	variant="import"
	pending={pending !== null}
	onCancel={onClose}
>
	<form
		class="csv-import"
		aria-busy={pending !== null}
		onsubmit={(event) => {
			event.preventDefault();
			void runPreview();
		}}
	>
		<label class="label" for={`${id}-file`}>{language.t('inventoryImport.file')}</label>
		<input
			id={`${id}-file`}
			class="file-input"
			type="file"
			accept=".csv,text/csv"
			disabled={pending !== null}
			onchange={chooseFile}
		/>
		<label class="label" for={`${id}-text`}>{language.t('inventoryImport.text')}</label>
		<textarea
			id={`${id}-text`}
			class="textarea csv-text"
			rows="6"
			spellcheck="false"
			maxlength={csvImportMaxCharacters}
			disabled={pending !== null}
			bind:value={text}></textarea>
		<div class="csv-options">
			<div>
				<span class="label">{language.t('inventoryImport.profile')}</span>
				<Select
					label={language.t('inventoryImport.profile')}
					disabled={pending !== null}
					bind:value={() => profile, (value) => (profile = value as CsvImportProfile)}
					options={profileOptions}
				/>
			</div>
			<div>
				<span class="label">{language.t('inventoryImport.defaultFinish')}</span>
				<Select
					label={language.t('inventoryImport.defaultFinish')}
					disabled={pending !== null}
					bind:value={() => defaultFinish, (value) => (defaultFinish = value as CsvImportFinish)}
					options={finishOptions}
				/>
			</div>
			<div>
				<span class="label">{language.t('inventoryImport.defaultCondition')}</span>
				<Select
					label={language.t('inventoryImport.defaultCondition')}
					disabled={pending !== null}
					bind:value={
						() => defaultCondition, (value) => (defaultCondition = value as CsvImportCondition)
					}
					options={conditionOptions}
				/>
			</div>
		</div>
		<div class="csv-actions">
			<button type="submit" class="btn btn-secondary" disabled={pending !== null}>
				{pending === 'preview'
					? language.t('inventoryImport.previewing')
					: language.t('inventoryImport.preview')}
			</button>
		</div>
	</form>

	{#if error}<p role="alert" class="text-sm text-error">{language.message(error)}</p>{/if}

	{#if current}
		<section class="csv-preview" aria-label={language.t('inventoryImport.previewLabel')}>
			{#if current.detectedProfile}<p>
					{language.t('inventoryImport.detected', {
						profile: profileLabels[current.detectedProfile]()
					})}
				</p>{/if}
			<p role="status">
				{language.t('inventoryImport.summary', {
					resolved: language.number(current.resolved.length),
					ambiguous: language.number(current.ambiguous.length),
					unresolved: language.number(current.unresolved.length)
				})}
			</p>
			{#if current.warnings.length}
				<details>
					<summary>
						{language.t(`inventoryImport.warnings.${language.plural(current.warnings.length)}`, {
							count: language.number(current.warnings.length)
						})}
					</summary>
					<ul>
						{#each current.warnings as warning, index (index)}<li>{warning.message}</li>{/each}
					</ul>
				</details>
			{/if}
			{#if rows.length}
				<div class="csv-table-wrap">
					<table class="csv-table">
						<thead>
							<tr>
								<th scope="col">{language.t('inventoryImport.column.status')}</th>
								<th scope="col">{language.t('ui.Card')}</th>
								<th scope="col">{language.t('ui.Quantity')}</th>
								<th scope="col">{language.t('ui.Set')}</th>
								<th scope="col">{language.t('inventory.label.finish')}</th>
								<th scope="col">{language.t('inventory.label.condition')}</th>
							</tr>
						</thead>
						<tbody>
							{#each rows.slice(0, shownRows) as row, index (index)}
								<tr data-status={row.status}>
									<td>
										{language.t(statusLabels[row.status])}
										{#if row.reason}<span class="csv-reason">{row.reason}</span>{/if}
									</td>
									<td class="csv-name">{row.name}</td>
									<td>{row.quantity === null ? '' : language.number(row.quantity)}</td>
									<td>{row.printing}</td>
									<td>
										{row.finish
											? language.t(row.finish === 'foil' ? 'notice.Foil' : 'notice.Nonfoil')
											: ''}
									</td>
									<td>{row.condition ?? ''}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				</div>
				{#if rows.length > shownRows}<p class="text-sm">
						{language.t('inventoryImport.moreRows', {
							shown: language.number(shownRows),
							total: language.number(rows.length)
						})}
					</p>{/if}
			{/if}
		</section>
	{/if}

	{#if tooManyRows}<p id={`${id}-limit`} role="alert" class="text-sm text-error">
			{language.t('inventoryImport.tooManyRows')}
		</p>{/if}
	{#if readOnly}<p id={`${id}-readonly`} class="text-sm">
			{language.t('inventoryImport.demo')}
		</p>{/if}
	<div class="csv-actions">
		<button type="button" class="btn btn-secondary" disabled={pending !== null} onclick={onClose}>
			{language.t('ui.Cancel')}
		</button>
		<button
			type="button"
			class="btn btn-primary"
			disabled={!current || copies === 0 || tooManyRows || pending !== null || readOnly}
			aria-describedby={readOnly ? `${id}-readonly` : tooManyRows ? `${id}-limit` : undefined}
			onclick={runCommit}
		>
			<Upload size={16} aria-hidden="true" class="shrink-0" />
			{pending === 'commit'
				? language.t('inventoryImport.committing')
				: language.t(`inventoryImport.commit.${language.plural(copies)}`, {
						count: language.number(copies)
					})}
		</button>
	</div>
</FormDialog>

<style>
	.csv-import,
	.csv-preview {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.csv-text {
		font-family: var(--font-mono, monospace);
		font-size: 0.8125rem;
	}
	.csv-options {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
		gap: 0.75rem;
	}
	.csv-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 0.75rem;
	}
	.csv-table-wrap {
		max-height: 18rem;
		overflow: auto;
	}
	.csv-table {
		width: 100%;
		font-size: 0.8125rem;
		border-collapse: collapse;
	}
	.csv-table th,
	.csv-table td {
		padding: 0.25rem 0.5rem;
		text-align: start;
		vertical-align: top;
	}
	.csv-table tr[data-status='unresolved'] td:first-child {
		color: var(--color-error, inherit);
	}
	.csv-reason {
		display: block;
		font-size: 0.75rem;
		opacity: 0.8;
	}
	.csv-name {
		overflow-wrap: anywhere;
	}
</style>
