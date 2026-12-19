export function deckLibraryColumns(view: 'grid' | 'compact', width: number): number {
	if (view === 'compact') return 1;
	if (width >= 330 && width < 464) return 2;
	return Math.max(1, Math.floor((width + 24) / 244));
}

export function deckLibraryTileMetrics(
	view: 'grid' | 'compact',
	width: number
): { columns: number; tileWidth: number; estimatedHeight: number } {
	const columns = deckLibraryColumns(view, width);
	const tileWidth = width > 0 ? (width - (columns - 1) * 24) / columns : 220;
	const estimatedHeight = view === 'compact' ? 100 : ((tileWidth - 26) * 680) / 488 + 205;
	return { columns, tileWidth, estimatedHeight };
}

export function toggleDeckSelection(
	selected: readonly string[],
	id: string,
	maxSelection: number
): string[] {
	if (selected.includes(id)) return selected.filter((entry) => entry !== id);
	if (selected.length >= maxSelection) return [...selected];
	return [...selected, id];
}

export function deckLibraryTileHref(currentUrl: { href: string }, id: string): string {
	const url = new URL(currentUrl.href);
	url.searchParams.set('deck', id);
	url.searchParams.delete('flow');
	return url.pathname + url.search;
}

export function deckLibraryPageHref(currentUrl: { href: string }, offset: number): string {
	const url = new URL(currentUrl.href);
	url.searchParams.set('dirPage', String(Math.floor(offset / 200) + 1));
	return url.pathname + url.search;
}

export function deckLibraryFilterUrl(
	currentUrl: { href: string },
	entries: Iterable<[string, FormDataEntryValue]>
): URL {
	const url = new URL(currentUrl.href);
	for (const key of ['dirQ', 'dirFormat', 'dirColor', 'dirSort', 'dirPage', 'dirOwnership'])
		url.searchParams.delete(key);
	for (const [key, value] of entries)
		if (key !== 'q' && typeof value === 'string' && value) url.searchParams.append(key, value);
	url.searchParams.set('dirPage', '1');
	return url;
}
