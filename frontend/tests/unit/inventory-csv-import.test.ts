import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import type { CardDocument } from '@spellbook/contracts/catalog.ts';
import {
	commitInventoryCsv,
	csvImportMaxCommitRows,
	exceedsCommitLimit,
	csvPreviewRows,
	previewRequestId,
	previewInventoryCsv,
	resolvedCopies,
	type CsvImportInput,
	type InventoryCsvPreview
} from '../../src/lib/inventory/csv-import.ts';

vi.mock('#lib/components/ui/dialog/FormDialog.svelte', async () => ({
	default: (await import('../__mocks__/FormDialog.svelte')).default
}));
const { default: InventoryImportDialog } =
	await import('../../src/lib/components/inventory/InventoryImportDialog.svelte');

const input: CsvImportInput = {
	text: 'Name\nOpt',
	profile: 'auto',
	defaultFinish: 'foil',
	defaultCondition: 'LP'
};
const card = { id: 'c1', name: 'Opt', set_code: 'xln', collector_number: '65' } as CardDocument;
const preview: InventoryCsvPreview = {
	detectedProfile: 'moxfield',
	resolved: [
		{ line: { raw: 'Opt', name: 'opt', quantity: 3, finish: 'foil', condition: 'NM' }, card }
	],
	ambiguous: [{ line: { raw: 'Island', name: 'Island', quantity: 2 }, candidates: [card, card] }],
	unresolved: [{ line: { raw: 'x,0' }, reason: 'Row 4: invalid quantity' }],
	warnings: []
};

function json(body: unknown, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json' }
	});
}

describe('inventory CSV import requests', () => {
	it('previews and commits CSV with the same input and a caller-owned requestId', async () => {
		const fetchFn = vi.fn().mockResolvedValueOnce(json(preview)).mockResolvedValueOnce(json({}));
		expect(await previewInventoryCsv(input, fetchFn)).toEqual(preview);
		await commitInventoryCsv(input, 'request-1', fetchFn);
		const [[previewUrl, previewInit], [commitUrl, commitInit]] = fetchFn.mock.calls;
		expect(previewUrl).toBe('/api/v1/mtg/inventory/import/preview');
		expect(JSON.parse(previewInit.body)).toEqual({ ...input, format: 'csv' });
		expect(commitUrl).toBe('/api/v1/mtg/inventory/import/commit');
		expect(JSON.parse(commitInit.body)).toEqual({
			...input,
			format: 'csv',
			requestId: 'request-1',
			source: 'import'
		});
	});

	it('surfaces API error messages', async () => {
		const fetchFn = vi.fn().mockResolvedValue(json({ message: 'Invalid CSV: bad' }, 400));
		await expect(previewInventoryCsv(input, fetchFn)).rejects.toThrow('Invalid CSV: bad');
		fetchFn.mockResolvedValue(new Response('busy', { status: 503 }));
		await expect(commitInventoryCsv(input, 'r', fetchFn)).rejects.toThrow(
			'Inventory import failed.'
		);
	});

	it('summarizes copies and orders problem rows first', () => {
		expect(resolvedCopies(preview)).toBe(3);
		expect(csvPreviewRows(preview)).toEqual([
			expect.objectContaining({
				status: 'unresolved',
				name: 'x,0',
				reason: 'Row 4: invalid quantity'
			}),
			expect.objectContaining({ status: 'ambiguous', name: 'Island', quantity: 2 }),
			expect.objectContaining({
				status: 'resolved',
				name: 'Opt',
				printing: 'XLN 65',
				finish: 'foil'
			})
		]);
	});
});

describe('inventory CSV commit limit', () => {
	it('blocks commits above 1,000 resolved rows', () => {
		const rows = (count: number) => ({ resolved: Array(count).fill(preview.resolved[0]) });
		expect(csvImportMaxCommitRows).toBe(1000);
		expect(exceedsCommitLimit(rows(1000))).toBe(false);
		expect(exceedsCommitLimit(rows(1001))).toBe(true);
	});

	it('has an English and German notice', async () => {
		const en = (await import('../../src/lib/i18n/en.json')).default;
		const de = (await import('../../src/lib/i18n/de.json')).default;
		expect(en['inventoryImport.tooManyRows']).toContain('1,000');
		expect(de['inventoryImport.tooManyRows']).toContain('1.000');
	});
});

describe('inventory CSV import requestId', () => {
	it('keeps the requestId when the same input is previewed again', () => {
		const mint = vi.fn(() => 'new');
		expect(previewRequestId({ input, requestId: 'kept' }, { ...input }, mint)).toBe('kept');
		expect(mint).not.toHaveBeenCalled();
	});

	it('mints a new requestId for a first preview or a changed input', () => {
		const mint = vi.fn(() => 'new');
		expect(previewRequestId(null, input, mint)).toBe('new');
		expect(previewRequestId({ input, requestId: '' }, input, mint)).toBe('new');
		for (const change of [
			{ text: 'Name\nIsland' },
			{ profile: 'generic' },
			{ defaultFinish: 'nonfoil' },
			{ defaultCondition: 'NM' }
		] as const) {
			expect(previewRequestId({ input, requestId: 'kept' }, { ...input, ...change }, mint)).toBe(
				'new'
			);
		}
	});
});

describe('InventoryImportDialog', () => {
	it('renders file, paste and profile inputs with commit disabled before preview', () => {
		const { body } = render(InventoryImportDialog, {
			props: { onClose: vi.fn(), onImported: vi.fn() }
		});
		expect(body).toContain('aria-label="Import inventory from CSV"');
		expect(body).toMatch(
			/type="file"[^>]*accept=".csv,text\/csv"|accept=".csv,text\/csv"[^>]*type="file"/
		);
		expect(body).toContain('<textarea');
		expect(body).toContain('Detect automatically');
		expect(body).toContain('Preview import');
		expect(body).toMatch(/<button[^>]*disabled[^>]*>[\s\S]*?Import 0 cards/);
		expect(body).not.toContain('read-only');
	});

	it('explains why Demo cannot commit', () => {
		const { body } = render(InventoryImportDialog, {
			props: { demo: true, onClose: vi.fn(), onImported: vi.fn() }
		});
		expect(body).toContain('The shared Demo account is read-only.');
		expect(body).toMatch(/aria-describedby="[^"]+-demo"/);
	});
});
