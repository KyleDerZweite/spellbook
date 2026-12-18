<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	import { getSearchSession } from '#lib/search/session.svelte.ts';
	import InventoryWorkspace from '#lib/features/inventory/InventoryWorkspace.svelte';
	import { createMtgInventoryModule } from '#lib/features/inventory/games/mtg/index.ts';
	import type { InventoryRouteData, InventoryRouteForm } from '#lib/features/inventory/types.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const language = useLanguage();
	const search = getSearchSession();
	const module = $derived(
		createMtgInventoryModule({
			demo: Boolean(data.demoSession),
			language,
			search
		})
	);
</script>

<InventoryWorkspace
	data={data as InventoryRouteData}
	form={form as InventoryRouteForm | null}
	{module}
/>
