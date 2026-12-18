<script lang="ts" generics="TItem extends { id: string }">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import { nextLoadedRange, type LoadedSpan } from '#lib/browsing/loadedSpan.ts';
	import type { Snippet } from 'svelte';
	import { tick, untrack } from 'svelte';
	import {
		restoreInitialBrowsePosition,
		captureBrowseAnchor,
		browseOriginShift,
		browseAnchorScrollTop
	} from '#lib/browsing/viewport.ts';
	let {
		total,
		span,
		getEntry,
		loadedIndexes,
		version,
		queryKey,
		pinnedIndexes = [],
		initialIndex = 0,
		stickyToolbarHeight = 0,
		row,
		onRange
	}: {
		total: number;
		span: LoadedSpan;
		getEntry: (index: number) => TItem | undefined;
		loadedIndexes: number[];
		version: number;
		queryKey: string;
		pinnedIndexes?: number[];
		initialIndex?: number;
		stickyToolbarHeight?: number;
		row: Snippet<[TItem, number]>;
		onRange: (start: number, end: number, reveal: boolean) => void;
	} = $props();
	let viewport = $state<HTMLUListElement | null>(null),
		scrollTop = $state(0),
		height = $state(650),
		measurementVersion = $state(0),
		focused = $state<number | null>(null),
		positioned = $state(false);
	let focusedSnapshot = $state<{ queryKey: string; index: number; entry: TItem } | null>(null);
	function rendered(index: number) {
		version;
		return (
			getEntry(index) ??
			(focusedSnapshot?.queryKey === queryKey && focusedSnapshot.index === index
				? focusedSnapshot.entry
				: undefined)
		);
	}
	const heights = new Map<number, { id: string; height: number }>();
	// Matches --virtual-row-estimate, so server-rendered rows already sit at their client offsets.
	let estimate = $state(80);
	let resizeObserver: ResizeObserver | undefined;
	let previousListTop: number | undefined;
	let prependAnchor:
		{ index: number; intra: number; owner: string; bounds: LoadedSpan } | undefined;
	function currentPrepend() {
		return prependAnchor?.owner === queryKey && prependAnchor.bounds === span
			? prependAnchor
			: undefined;
	}
	let prependFrame = 0;
	let pendingMeasurements = 0;
	// Initial row observers settle across layout frames; retain the pre-click row until then.
	function settlePrepend() {
		if (prependFrame) cancelAnimationFrame(prependFrame);
		prependFrame = requestAnimationFrame(() => {
			prependFrame = requestAnimationFrame(() => {
				prependFrame = 0;
				if (pendingMeasurements) {
					settlePrepend();
					return;
				}
				prependAnchor = undefined;
			});
		});
	}
	function offset(index: number) {
		measurementVersion;
		let value = index * estimate;
		for (const [i, row] of heights) if (i < index) value += row.height - estimate;
		return value;
	}
	/** CSS offset from the span start; unmeasured rows use the responsive CSS estimate. */
	function cssOffset(index: number) {
		measurementVersion;
		let rows = 0,
			pixels = 0;
		for (const [i, row] of heights)
			if (i >= span.start && i < index) {
				rows++;
				pixels += row.height;
			}
		return `calc(var(--virtual-row-estimate) * ${index - span.start - rows} + ${pixels}px)`;
	}
	function indexAt(top: number, bounds = span) {
		const absolute = top + offset(bounds.start);
		let low = bounds.start,
			high = bounds.end;
		while (low < high) {
			const middle = Math.floor((low + high) / 2);
			if (offset(middle + 1) <= absolute) low = middle + 1;
			else high = middle;
		}
		return Math.min(low, Math.max(bounds.start, bounds.end - 1));
	}
	let start = $derived.by(() => {
		measurementVersion;
		version;
		return Math.max(span.start, indexAt(scrollTop) - 4);
	});
	let end = $derived.by(() => {
		measurementVersion;
		version;
		return Math.min(span.end, indexAt(scrollTop + height) + 5, start + 195);
	});
	let indexes = $derived(
		[
			...new Set([
				...pinnedIndexes,
				...(focused === null ? [] : [focused]),
				...Array.from({ length: Math.max(0, Math.min(200, end - start)) }, (_, i) => start + i)
			])
		]
			.slice(0, 200)
			.filter((i) => i >= 0 && i < total)
			.sort((a, b) => a - b)
	);
	let measuredCount = $derived.by(() => {
		measurementVersion;
		return heights.size;
	});
	let rows = $derived(
		indexes.map((index) => {
			const entry = rendered(index);
			return { queryKey, index, entry, key: JSON.stringify([queryKey, index, entry?.id ?? null]) };
		})
	);
	export function anchor() {
		const relativeTop = viewport ? viewportTop() - viewport.getBoundingClientRect().top : scrollTop;
		const captured = captureBrowseAnchor(
			relativeTop,
			indexAt,
			(index) => offset(index) - offset(span.start)
		);
		return { id: rendered(captured.index)?.id ?? null, ...captured };
	}
	export async function scrollToIndex(
		index: number,
		intra = 0,
		isCurrent: () => boolean = () => true
	) {
		await tick();
		if (viewport && isCurrent()) {
			const top = viewport.getBoundingClientRect().top + window.scrollY;
			previousListTop = top;
			window.scrollTo({
				top: browseAnchorScrollTop(top, offset(index) - offset(span.start), intra, viewportTop()),
				behavior: 'instant'
			});
			readGeometry();
		}
	}
	function measure(node: HTMLElement, slot: { queryKey: string; index: number; entry?: TItem }) {
		const { index, queryKey: owner } = slot;
		const id = slot.entry?.id;
		if (!id) return;
		let frame = 0;
		const observer = new ResizeObserver(() => {
			if (frame) return;
			pendingMeasurements++;
			// Publish measured geometry outside ResizeObserver delivery.
			frame = requestAnimationFrame(() => {
				frame = 0;
				pendingMeasurements--;
				if (queryKey !== owner || rendered(index)?.id !== id || !node.isConnected) return;
				const measured = node.getBoundingClientRect().height + 8;
				const old = heights.get(index);
				if (old?.id === id && Math.abs(old.height - measured) < 0.5) return;
				const previous = old?.height ?? estimate;
				heights.set(index, { id, height: measured });
				const retainedAnchor = currentPrepend();
				if (retainedAnchor) {
					const captured = retainedAnchor;
					void scrollToIndex(captured.index, captured.intra, () => currentPrepend() === captured);
					settlePrepend();
				} else if (viewport && index < indexAt(scrollTop)) {
					window.scrollBy({ top: measured - previous, behavior: 'instant' });
					readGeometry();
				}
				measurementVersion++;
			});
		});
		observer.observe(node);
		return {
			destroy() {
				observer.disconnect();
				if (frame) {
					cancelAnimationFrame(frame);
					frame = 0;
					pendingMeasurements--;
				}
			}
		};
	}
	$effect(() => {
		queryKey;
		untrack(() => {
			heights.clear();
			previousListTop = undefined;
			prependAnchor = undefined;
			if (prependFrame) cancelAnimationFrame(prependFrame);
			focused = null;
			focusedSnapshot = null;
			measurementVersion++;
			scrollTop = 0;
			positioned = false;
			const owner = queryKey;
			if (initialIndex > 0) {
				void scrollToIndex(initialIndex, 0, () => queryKey === owner).then(() => {
					if (viewport && queryKey === owner) positioned = true;
				});
			} else {
				void tick().then(() => {
					if (!viewport || queryKey !== owner) return;
					restoreInitialBrowsePosition(window, 0, 0, 0);
					readGeometry();
					positioned = true;
				});
			}
		});
	});
	$effect(() => {
		version;
		const retained = new Set([
			...loadedIndexes,
			...pinnedIndexes,
			...(focused === null ? [] : [focused])
		]);
		untrack(() => {
			const captured = currentPrepend() ?? anchor();
			const owner = queryKey;
			const bounds = span;
			const anchorIndex = captured.index,
				intra = captured.intra;
			let changed = false;
			for (const index of heights.keys())
				if (!retained.has(index)) {
					heights.delete(index);
					changed = true;
				}
			if (changed) {
				measurementVersion++;
				if (viewport) {
					void scrollToIndex(anchorIndex, intra, () => queryKey === owner && span === bounds);
				}
			}
		});
	});
	$effect(() => {
		if (!viewport) return;
		const element = viewport;
		const readEstimate = () => {
			const value = parseFloat(
				getComputedStyle(element).getPropertyValue('--virtual-row-estimate')
			);
			if (value > 0) estimate = value;
		};
		readEstimate();
		const scroll = () => readGeometry();
		const resize = () => {
			readEstimate();
			readGeometry();
		};
		const focus = (event: FocusEvent) => {
			const target = event.target;
			if (!(target instanceof HTMLElement)) return;
			const row = target.closest<HTMLElement>('[data-inventory-index]');
			if (!row) {
				focused = null;
				focusedSnapshot = null;
				return;
			}
			const index = Number(row.dataset.inventoryIndex);
			const entry = getEntry(index);
			if (
				!entry ||
				row.dataset.inventoryQuery !== queryKey ||
				entry.id !== row.dataset.inventoryEntry
			)
				return;
			focused = index;
			focusedSnapshot = { queryKey, index, entry };
		};
		window.addEventListener('scroll', scroll, { passive: true });
		window.addEventListener('resize', resize, { passive: true });
		element.addEventListener('focusin', focus);
		let layoutFrame = 0;
		resizeObserver = new ResizeObserver(() => {
			if (layoutFrame) return;
			layoutFrame = requestAnimationFrame(() => {
				layoutFrame = 0;
				const nextTop = element.getBoundingClientRect().top + window.scrollY;
				const previous = previousListTop;
				previousListTop = nextTop;
				if (positioned && previous !== undefined) {
					const shift = browseOriginShift(previous, nextTop, window.scrollY, viewportTop());
					if (shift) window.scrollBy({ top: shift, behavior: 'instant' });
				}
				readGeometry();
			});
		});
		resizeObserver.observe(element);
		if (element.parentElement) resizeObserver.observe(element.parentElement);
		return () => {
			window.removeEventListener('scroll', scroll);
			window.removeEventListener('resize', resize);
			element.removeEventListener('focusin', focus);
			resizeObserver?.disconnect();
			if (layoutFrame) cancelAnimationFrame(layoutFrame);
			if (prependFrame) cancelAnimationFrame(prependFrame);
			prependAnchor = undefined;
		};
	});
	function viewportTop() {
		const headerHeight =
			parseFloat(
				getComputedStyle(document.documentElement).getPropertyValue('--app-header-height')
			) || 80;
		return headerHeight + stickyToolbarHeight;
	}
	function readGeometry() {
		if (!viewport) return;
		scrollTop = Math.max(0, -viewport.getBoundingClientRect().top + viewportTop());
		height = Math.max(0, window.innerHeight - viewportTop());
	}
	$effect(() => readGeometry());
	let previousSpan: typeof span | undefined;
	let previousOwner: string | undefined;
	$effect.pre(() => {
		const next = span;
		const owner = queryKey;
		untrack(() => {
			const old = previousOwner === owner ? previousSpan : undefined;
			previousOwner = owner;
			previousSpan = next;
			if (!old || next.start >= old.start || !positioned || !viewport) return;
			const origin = previousListTop ?? viewport.getBoundingClientRect().top + window.scrollY;
			const captured = captureBrowseAnchor(
				viewportTop() - origin + window.scrollY,
				(top) => indexAt(top, old),
				(index) => offset(index) - offset(old.start)
			);
			prependAnchor = { ...captured, owner, bounds: next };
			const pending = prependAnchor;
			scrollTop = Math.max(0, offset(captured.index) - offset(next.start) + captured.intra);
			void scrollToIndex(captured.index, captured.intra, () => currentPrepend() === pending).then(
				() => {
					if (currentPrepend() === pending) settlePrepend();
				}
			);
		});
	});
	$effect(() => {
		if (positioned) {
			const reveal = nextLoadedRange(span, indexAt(scrollTop + height) + 1, total) !== null;
			untrack(() => onRange(start, end, reveal));
		}
	});
</script>

<ul
	bind:this={viewport}
	class="virtual-inventory"
	aria-label={language.t('ui.Inventory.entries')}
	style:height={cssOffset(span.end)}
	data-browse-span-start={span.start}
	data-browse-span-end={span.end}
	data-measurements={measuredCount}
	data-inventory-rendered={rows.length}
>
	{#each rows as slot (slot.key)}<li
			class="virtual-row"
			data-inventory-index={slot.index}
			data-inventory-query={slot.queryKey}
			data-inventory-entry={slot.entry?.id}
			style:top={cssOffset(slot.index)}
			use:measure={slot}
		>
			{#if slot.entry}{@render row(slot.entry, slot.index)}{:else}<div
					class="row-placeholder"
					aria-label={language.t('ui.Loading.inventory.entry')}
					aria-busy="true"
				></div>{/if}
		</li>{/each}
</ul>

<style>
	.virtual-inventory {
		/* Typical row height plus the 8px row gap, per Inventory row layout. */
		--virtual-row-estimate: 80px;
		position: relative;
		margin: 0;
		padding: 0;
		list-style: none;
		overflow-anchor: none;
		min-width: 0;
	}
	.virtual-row {
		position: absolute;
		left: 0;
		right: 0;
		min-width: 0;
		list-style: none;
	}
	@media (max-width: 1100px) {
		.virtual-inventory {
			--virtual-row-estimate: 128px;
		}
	}
	.row-placeholder {
		height: calc(var(--virtual-row-estimate) - 8px);
		background: var(--color-surface);
		border-radius: 0.5rem;
		opacity: 0.45;
	}
</style>
