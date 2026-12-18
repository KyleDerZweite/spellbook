import { DISCOVERY_PAGE_SIZE } from '#lib/decks/discovery-query.ts';

export function parseDiscoveryBudget(raw: string): number | null {
	const normalized = raw.trim().replace(',', '.');
	if (!normalized) return null;
	const parsed = Number(normalized);
	return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1_000_000 ? parsed : null;
}

export function parseDiscoveryMinOwnership(raw: string): number | null {
	if (!raw) return null;
	const parsed = Number(raw);
	return Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : null;
}

export function discoveryFormatLabel(format: string): string {
	return format ? `${format[0].toUpperCase()}${format.slice(1)}` : '';
}

export function discoveryPagination(
	total: number,
	page: number,
	pageSize = DISCOVERY_PAGE_SIZE
): { totalPages: number; currentPage: number } {
	const totalPages = Math.max(1, Math.ceil(total / pageSize));
	return { totalPages, currentPage: Math.min(page, totalPages) };
}
