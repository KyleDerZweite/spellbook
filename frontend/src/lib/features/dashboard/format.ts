import type { Locale } from '#lib/i18n/locale.ts';

/** Format a quantity share with locale-aware grouping and at most one decimal place. */
export function formatShare(value: number, total: number, locale: Locale): string {
	const percent = total ? (value / total) * 100 : 0;
	return `${percent.toLocaleString(locale, { maximumFractionDigits: 1 })}%`;
}

/** Format an ISO timestamp in UTC, retaining the raw value when it cannot be parsed. */
export function formatTimestamp(value: string, locale: Locale, unavailable: string): string {
	const date = new Date(value);
	return Number.isNaN(date.getTime())
		? value || unavailable
		: date.toLocaleString(locale, {
				timeZone: 'UTC',
				dateStyle: 'medium',
				timeStyle: 'short'
			}) + ' UTC';
}

/** Take an ordered bounded prefix without mutating the source distribution. */
export function boundedDistribution<T>(items: readonly T[], limit: number): T[] {
	return items.slice(0, limit);
}
