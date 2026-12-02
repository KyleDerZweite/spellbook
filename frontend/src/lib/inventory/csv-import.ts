import type { CardDocument } from '@spellbook/contracts/catalog.ts';

export const csvImportProfiles = ['auto', 'manabox', 'moxfield', 'archidekt', 'generic'] as const;
export type CsvImportProfile = (typeof csvImportProfiles)[number];
export type CsvImportFinish = 'nonfoil' | 'foil';
export type CsvImportCondition = 'NM' | 'LP' | 'MP' | 'HP' | 'DMG';
/** The API bounds import text by characters. */
export const csvImportMaxCharacters = 200_000;
/** The commit API accepts at most this many resolved rows per import. */
export const csvImportMaxCommitRows = 1000;

export function exceedsCommitLimit(preview: Pick<InventoryCsvPreview, 'resolved'>): boolean {
	return preview.resolved.length > csvImportMaxCommitRows;
}

export function sameCsvImportInput(a: CsvImportInput, b: CsvImportInput): boolean {
	return (
		a.text === b.text &&
		a.profile === b.profile &&
		a.defaultFinish === b.defaultFinish &&
		a.defaultCondition === b.defaultCondition
	);
}

/** Keep the requestId when the same input is previewed again so a retried commit stays idempotent. */
export function previewRequestId(
	previous: { input: CsvImportInput; requestId: string } | null,
	submitted: CsvImportInput,
	mint: () => string = () => crypto.randomUUID()
): string {
	return previous?.requestId && sameCsvImportInput(previous.input, submitted)
		? previous.requestId
		: mint();
}

export interface CsvImportInput {
	text: string;
	profile: CsvImportProfile;
	defaultFinish: CsvImportFinish;
	defaultCondition: CsvImportCondition;
}

interface CsvImportLine {
	raw: string;
	name?: string;
	quantity?: number;
	setCode?: string | null;
	collectorNumber?: string | null;
	finish?: CsvImportFinish;
	condition?: CsvImportCondition;
}

export interface InventoryCsvPreview {
	detectedProfile?: Exclude<CsvImportProfile, 'auto'>;
	resolved: { line: CsvImportLine; card: CardDocument }[];
	ambiguous: { line: CsvImportLine; candidates: CardDocument[] }[];
	unresolved: { line: CsvImportLine; reason: string }[];
	warnings: { code: string; message: string }[];
}

export type CsvPreviewStatus = 'resolved' | 'ambiguous' | 'unresolved';
export interface CsvPreviewRow {
	status: CsvPreviewStatus;
	name: string;
	quantity: number | null;
	printing: string;
	finish: CsvImportFinish | null;
	condition: CsvImportCondition | null;
	reason: string | null;
}

const base = '/api/v1/mtg/inventory/import';

async function post<T>(path: string, body: object, fetchFn: typeof fetch): Promise<T> {
	const response = await fetchFn(`${base}/${path}`, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
	if (!response.ok) {
		const data = (await response.json().catch(() => null)) as { message?: unknown } | null;
		throw new Error(
			typeof data?.message === 'string' && data.message ? data.message : 'Inventory import failed.'
		);
	}
	return (await response.json()) as T;
}

export function previewInventoryCsv(
	input: CsvImportInput,
	fetchFn: typeof fetch = fetch
): Promise<InventoryCsvPreview> {
	return post('preview', { ...input, format: 'csv' }, fetchFn);
}

export function commitInventoryCsv(
	input: CsvImportInput,
	requestId: string,
	fetchFn: typeof fetch = fetch
): Promise<unknown> {
	return post('commit', { ...input, format: 'csv', requestId, source: 'import' }, fetchFn);
}

/** Copies the commit would add, matching the server's resolved operations. */
export function resolvedCopies(preview: InventoryCsvPreview): number {
	return preview.resolved.reduce((total, { line }) => total + (line.quantity ?? 0), 0);
}

export function csvPreviewRows(preview: InventoryCsvPreview): CsvPreviewRow[] {
	const row = (status: CsvPreviewStatus, line: CsvImportLine, reason: string | null = null) => ({
		status,
		name: line.name || line.raw,
		quantity: line.quantity ?? null,
		printing: [line.setCode?.toUpperCase(), line.collectorNumber].filter(Boolean).join(' '),
		finish: line.finish ?? null,
		condition: line.condition ?? null,
		reason
	});
	return [
		...preview.unresolved.map(({ line, reason }) => row('unresolved', line, reason)),
		...preview.ambiguous.map(({ line }) => row('ambiguous', line)),
		...preview.resolved.map(({ line, card }) => ({
			...row('resolved', line),
			name: card.name,
			printing: `${card.set_code.toUpperCase()} ${card.collector_number}`
		}))
	];
}
