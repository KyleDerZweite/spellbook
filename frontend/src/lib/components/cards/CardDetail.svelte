<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import type { HistoricalHoldingIdentity } from '@spellbook/contracts/inventory-value.ts';
	import { Dialog } from 'bits-ui';
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import type { CardDocument } from '#lib/search/types.ts';
	import CardInspector from './CardInspector.svelte';

	interface Props {
		card: CardDocument;
		inventoryEntryId?: string;
		inventoryHistoryIdentity?: HistoricalHoldingIdentity;
		inventoryPriceRefreshKey?: string;
		onClose: () => void;
		actions?: Snippet<[CardDocument]>;
		returnFocus?: HTMLElement | null;
		callerPending?: boolean;
		onPendingChange?: (pending: boolean) => void;
	}
	let {
		card,
		onClose,
		actions,
		returnFocus,
		callerPending = false,
		onPendingChange,
		inventoryEntryId,
		inventoryHistoryIdentity,
		inventoryPriceRefreshKey
	}: Props = $props();
	let detailOpen = $state(false);
	let quickAddPending = $state(false);
	let pending = $derived(callerPending || quickAddPending);
	let initialFocus: HTMLElement | null = null;
	$effect(() => {
		initialFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		detailOpen = true;
	});
	function changeOpen(open: boolean) {
		if (!open && pending) return;
		detailOpen = open;
		if (!open) onClose();
	}
</script>

<Dialog.Root open={detailOpen} onOpenChange={changeOpen}>
	<Dialog.Portal>
		<Dialog.Overlay
			class="fixed inset-0 z-[110] flex items-end justify-center sm:items-center sm:p-4 lg:p-8"
			style="background: rgba(8, 11, 13, 0.85); backdrop-filter: blur(4px);"
		>
			<Dialog.Content
				escapeKeydownBehavior={pending ? 'ignore' : 'close'}
				interactOutsideBehavior={pending ? 'ignore' : 'close'}
				onCloseAutoFocus={(event) => {
					const target = returnFocus ?? initialFocus;
					if (target?.isConnected) {
						event.preventDefault();
						target.focus({ preventScroll: true });
					}
				}}
				class="modal-content relative z-[111] flex w-full flex-col overflow-y-auto overscroll-contain rounded-t-xl border border-border bg-(--color-card) shadow-xl sm:max-w-5xl sm:rounded-lg"
				style="max-height: 92dvh;"
			>
				<Dialog.Title class="sr-only">{card.name}</Dialog.Title>
				<Dialog.Description class="sr-only">
					{language.t('ui.Card.information.and.printing.selection')}
				</Dialog.Description>
				<CardInspector
					{card}
					{actions}
					{callerPending}
					{inventoryEntryId}
					{inventoryHistoryIdentity}
					{inventoryPriceRefreshKey}
					onPendingChange={(value) => {
						quickAddPending = value;
						onPendingChange?.(value);
					}}
				/>
				<Dialog.Close
					disabled={pending}
					class="btn btn-ghost btn-icon absolute right-2 top-2 z-10"
					aria-label={language.t('ui.Close.card.detail')}
				>
					<X size={20} aria-hidden="true" />
				</Dialog.Close>
			</Dialog.Content>
		</Dialog.Overlay>
	</Dialog.Portal>
</Dialog.Root>
