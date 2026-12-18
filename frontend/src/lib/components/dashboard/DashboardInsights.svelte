<script lang="ts">
	import type { DashboardSummary } from '@spellbook/contracts/dashboard.ts';
	import DashboardDecks from './DashboardDecks.svelte';
	import DashboardQuickActions from './DashboardQuickActions.svelte';
	import InsightsTypePanel from '#lib/features/dashboard/InsightsTypePanel.svelte';
	import InsightsColorPanel from '#lib/features/dashboard/InsightsColorPanel.svelte';
	import InsightsSetsPanel from '#lib/features/dashboard/InsightsSetsPanel.svelte';
	import InsightsRecentPanel from '#lib/features/dashboard/InsightsRecentPanel.svelte';

	let { dashboard }: { dashboard: DashboardSummary } = $props();
	const sets = $derived(dashboard.sets);
</script>

<div class="insights">
	<InsightsTypePanel catalogBreakdown={dashboard.catalogBreakdown} />
	<InsightsColorPanel {dashboard} />
	<InsightsSetsPanel {sets} catalogBreakdown={dashboard.catalogBreakdown} />
	<DashboardQuickActions />
	<div class="dashboard-secondary">
		<DashboardDecks {dashboard} />
		<InsightsRecentPanel entries={dashboard.recentEntries} />
	</div>
</div>

<style>
	.insights {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 16px;
	}
	.dashboard-secondary {
		grid-column: 1 / -1;
		display: grid;
		grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		gap: 16px;
		min-width: 0;
	}
	@media (max-width: 1149px) {
		.insights {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
		.dashboard-secondary {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 620px) {
		.insights {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
