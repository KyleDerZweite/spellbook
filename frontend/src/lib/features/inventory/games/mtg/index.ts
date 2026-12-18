import { translate } from '#lib/i18n/messages.ts';
import { isPrimaryClick } from '#lib/search/navigation.ts';
import { describeInventoryRemoval, isNewInventoryEntry } from '#lib/mtg/inventory-view.ts';
import type { InventoryGameModule, InventoryLanguage } from '../../types.ts';
import { createMtgDemoAdapter } from './demo-adapter.ts';
import { createMtgLiveAdapter } from './live-adapter.ts';
import { mtgFilterCodec } from './filters.ts';
import type { MtgFacets, MtgFilters, MtgItem, MtgMeta } from './model.ts';
import type { InventoryQuery } from '@spellbook/contracts/inventory.ts';
import MtgFilterControls from './MtgFilterControls.svelte';
import MtgActiveFilters from './MtgActiveFilters.svelte';
import MtgSortControl from './MtgSortControl.svelte';
import MtgColumns from './MtgColumns.svelte';
import MtgNativeFilters from './MtgNativeFilters.svelte';
import MtgMetadata from './MtgMetadata.svelte';
import MtgRowBadges from './MtgRowBadges.svelte';
import MtgSetProgress from './MtgSetProgress.svelte';
import MtgNotesRecovery from './MtgNotesRecovery.svelte';
import MtgDetail from './MtgDetail.svelte';
import MtgInventoryImportDialog from './MtgInventoryImportDialog.svelte';
import MtgGroupEditor from './MtgGroupEditor.svelte';
import MtgEntryGroups from './MtgEntryGroups.svelte';

export type MtgInventoryModule = InventoryGameModule<
	MtgItem,
	MtgMeta,
	InventoryQuery,
	MtgFilters,
	MtgFacets
>;

/** Creates the MTG game module for the current backing store (live or demo). */
export function createMtgInventoryModule(options: {
	demo: boolean;
	language: InventoryLanguage;
	search: { open(query?: string, trigger?: HTMLElement): void };
}): MtgInventoryModule {
	const adapter = options.demo ? createMtgDemoAdapter() : createMtgLiveAdapter();
	return {
		id: 'mtg',
		adapter,
		filters: mtgFilterCodec,
		components: {
			FilterControls: MtgFilterControls,
			ActiveFilters: MtgActiveFilters,
			SortControl: MtgSortControl,
			Columns: MtgColumns,
			NativeFilters: MtgNativeFilters,
			Metadata: MtgMetadata,
			RowBadges: MtgRowBadges,
			SetProgress: MtgSetProgress,
			NotesRecovery: MtgNotesRecovery,
			Detail: MtgDetail,
			ImportDialog: MtgInventoryImportDialog,
			GroupEditor: MtgGroupEditor,
			EntryGroups: MtgEntryGroups,
			RemovalDescription: (item) =>
				describeInventoryRemoval(
					{
						quantity: item.quantity,
						name: item.name,
						setCode: item.gameMeta.setCode,
						finish: item.gameMeta.finish,
						condition: item.gameMeta.condition
					},
					options.language.locale
				)
		},
		routes: { searchHref: '/mtg/search', exportHref: '/api/v1/mtg/inventory/export' },
		labels: {
			inspect: (card) =>
				options.language.t('message.Inspect.p0.p1.p2.p3', {
					p0: String(card.name),
					p1: String(card.gameMeta.setCode.toUpperCase()),
					p2:
						card.gameMeta.finish === 'foil'
							? options.language.t('notice.Foil')
							: options.language.t('notice.Nonfoil'),
					p3: String(card.gameMeta.condition)
				}),
			actions: (card) =>
				options.language.t('message.Actions.for.p0.p1.p2.p3', {
					p0: String(card.name),
					p1: String(card.gameMeta.setCode.toUpperCase()),
					p2:
						card.gameMeta.finish === 'foil'
							? options.language.t('notice.Foil')
							: options.language.t('notice.Nonfoil'),
					p3: String(card.gameMeta.condition)
				}),
			metadata: (card) => ({
				setCode: card.gameMeta.setCode,
				finish: card.gameMeta.finish,
				condition: card.gameMeta.condition
			}),
			isNew: (card, asOf) => isNewInventoryEntry(card.createdAt, asOf)
		},
		openSearch(event: MouseEvent) {
			if (!isPrimaryClick(event)) return;
			event.preventDefault();
			options.search.open(
				undefined,
				event.currentTarget instanceof HTMLElement ? event.currentTarget : undefined
			);
		}
	};
}
