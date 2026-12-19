export type Rgb = readonly [number, number, number];

/** Parses `#rgb`, `#rrggbb` or `rgb(r, g, b)` into 0-255 channels. */
export function parseColor(value: string): Rgb | null {
	const input = value.trim().toLowerCase();
	const hex = input.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
	if (hex) {
		const digits =
			hex[1].length === 3
				? hex[1]
						.split('')
						.map((digit) => digit + digit)
						.join('')
				: hex[1];
		return [
			parseInt(digits.slice(0, 2), 16),
			parseInt(digits.slice(2, 4), 16),
			parseInt(digits.slice(4, 6), 16)
		];
	}
	const rgb = input.match(/^rgb\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)\s*\)$/);
	if (!rgb) return null;
	const channels = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
	if (channels.some((channel) => channel < 0 || channel > 255)) return null;
	return channels as unknown as Rgb;
}

function channelLuminance(channel: number): number {
	const normalized = channel / 255;
	return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: Rgb): number {
	return (
		0.2126 * channelLuminance(color[0]) +
		0.7152 * channelLuminance(color[1]) +
		0.0722 * channelLuminance(color[2])
	);
}

/** WCAG 2.x contrast ratio between two colors (1-21). */
export function contrastRatio(foreground: Rgb, background: Rgb): number {
	const first = relativeLuminance(foreground);
	const second = relativeLuminance(background);
	const lighter = Math.max(first, second);
	const darker = Math.min(first, second);
	return (lighter + 0.05) / (darker + 0.05);
}
