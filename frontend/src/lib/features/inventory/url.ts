type UrlLike = Pick<URL, 'search' | 'href' | 'pathname' | 'origin'>;

/** SvelteKit keeps the loaded URL while shallow navigation changes the current view. */
export function effectiveInventoryUrl(
	current: {
		url: UrlLike;
		shallow?: { url: UrlLike } | null;
		state?: {
			searchOverlay?: { background?: string };
			searchFullView?: { background?: string };
		};
	},
	routePath: string
): UrlLike {
	if (current.shallow?.url.pathname === routePath) return current.shallow.url;
	const background =
		current.state?.searchOverlay?.background ?? current.state?.searchFullView?.background;
	if (background) {
		try {
			const url = new URL(background, current.url.href);
			if (url.origin === current.url.origin && url.pathname === routePath) return url;
		} catch {
			/* A stale history entry falls back to the native route. */
		}
	}
	return current.url;
}

/** Remove named-action segments from a query string while preserving the route state. */
export function withoutActionSegments(search: string): URLSearchParams {
	const query = new URLSearchParams(search);
	for (const key of [...query.keys()]) {
		if (key.startsWith('/')) query.delete(key);
	}
	return query;
}
