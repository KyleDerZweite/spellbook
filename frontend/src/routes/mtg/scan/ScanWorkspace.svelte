<script lang="ts">
	import { useLanguage } from '#lib/i18n/context.ts';
	const language = useLanguage();
	import Plus from '@lucide/svelte/icons/plus';
	import SavedStateStatus from '#lib/saved-state/SavedStateStatus.svelte';
	import { goto } from '$app/navigation';
	import { untrack, onMount, onDestroy } from 'svelte';
	import { workspaceSavedState } from '#lib/saved-state/workspace.svelte.ts';
	import { readSavedJSON } from '#lib/saved-state/read.ts';
	import type { ResourceSubscription } from '#lib/saved-state/workspace.ts';
	import { createScanSave } from '#lib/scan/save.ts';
	import Select from '#lib/components/ui/select/Select.svelte';
	import { cachedCardImage, cardImageSrc } from '#lib/cards/card-image.ts';
	import type { CardDocument } from '#lib/search/types.ts';
	import type { ScanCandidate, ScanSession, ScanSessionResult } from '@spellbook/contracts/scan.ts';

	let {
		sessions,
		accountId,
		initialResult
	}: { sessions: ScanSession[]; accountId: string; initialResult: ScanSessionResult | null } =
		$props();
	let recentSessions = $state(untrack(() => sessions));
	let subscription: ResourceSubscription | undefined = $state();
	let unavailable = $state(false);
	onMount(() => {
		subscription = workspaceSavedState.subscribe({
			topics: ['scan'],
			clear: () => {
				result = null;
				recentSessions = [];
				selected = null;
				hits = [];
				printings = [];
				files = undefined;
				clearPreview();
				pendingCommit = null;
				confirmed = false;
				query = '';
				sessionInput = '';
				searchGeneration++;
			},
			refresh: async (lease) => {
				const id = session?.id;
				const current = () =>
					lease.current() &&
					mounted &&
					workspaceSavedState.isActive(accountId) &&
					session?.id === id;
				const guarded = { signal: lease.signal, current };
				const list = await readSavedJSON<{ sessions: ScanSession[] }>(
					`${api}/scan/sessions`,
					guarded
				);
				if (list && current()) recentSessions = list.sessions;
				if (!id || !current()) return;
				try {
					const saved = await readSavedJSON<ScanSessionResult>(
						`${api}/scan/sessions/${id}/result`,
						guarded
					);
					if (saved && current()) {
						result = saved;
						readFailure = '';
						unavailable = false;
					}
				} catch (cause) {
					if (current()) {
						unavailable = true;
						readFailure =
							cause instanceof Error
								? language.message(cause.message)
								: language.t('ui.Saved.scan.details.are.unavailable');
					}
					throw cause;
				}
			}
		});
		subscription.invalidate();
		return () => subscription?.dispose();
	});
	let result = $state(untrack(() => initialResult));
	let busy = $state(false);
	let searching = $state(false);
	let message = $state('');
	let failure = $state('');
	let query = $state('');
	let hits = $state<CardDocument[]>([]);
	let searched = $state(false);
	let printings = $state<CardDocument[]>([]);
	let printingCount = $state(0);
	let selected = $state<ScanCandidate | null>(untrack(() => initialResult?.reviewItems[0] ?? null));
	let quantity = $state(untrack(() => initialResult?.reviewItems[0]?.quantity ?? 1));
	let finish = $state(untrack(() => initialResult?.reviewItems[0]?.finish ?? 'nonfoil'));
	let condition = $state(untrack(() => initialResult?.reviewItems[0]?.condition ?? 'NM'));
	let reviewArtifactId = $state(untrack(() => initialResult?.lastResult?.artifactId));
	let confirmed = $state(false);
	let files = $state<FileList>();
	let previewUrl = $state('');
	let previewArtifactId = $state('');
	function clearPreview() {
		if (previewUrl) URL.revokeObjectURL(previewUrl);
		previewUrl = '';
		previewArtifactId = '';
	}
	let sessionInput = $state(untrack(() => initialResult?.session?.id ?? ''));
	let searchGeneration = 0;
	let pendingCommit: { key: string; body: string } | null = null;
	const api = '/api/v1/mtg';
	let readFailure = $state('');
	let mounted = true;
	onDestroy(() => {
		mounted = false;
		clearPreview();
	});
	const saved = createScanSave({
		commit: (body) =>
			request<import('@spellbook/contracts/scan.ts').ScanCommitAcknowledgement>(
				`${api}/scan/review/commit`,
				{ method: 'POST', headers: { 'Content-Type': 'application/json' }, body }
			),
		read: (id) => request<ScanSessionResult>(`${api}/scan/sessions/${id}/result`)
	});
	const conditions = $derived([
		['NM', language.t('ui.Near.mint')],
		['LP', language.t('ui.Lightly.played')],
		['MP', language.t('ui.Moderately.played')],
		['HP', language.t('ui.Heavily.played')],
		['DMG', language.t('ui.Damaged')]
	]);
	const session = $derived(result?.session);
	const artifact = $derived(result?.lastResult ? { id: result.lastResult.artifactId } : undefined);
	const candidates = $derived(result?.lastResult?.candidates ?? []);
	const editable = $derived(
		!unavailable &&
			(!selected || reviewArtifactId === artifact?.id) &&
			(session?.status === 'open' || session?.status === 'pending_review')
	);
	const changedPhoto = $derived(!!selected && !!artifact && reviewArtifactId !== artifact.id);
	const selectedPrinting = $derived(printings.find((card) => card.id === selected?.catalogCardId));
	const validQuantity = $derived(
		Number.isSafeInteger(quantity) && quantity > 0 && quantity <= 2147483647
	);

	async function request<T>(path: string, init?: RequestInit): Promise<T> {
		const response = await fetch(path, init);
		if (response.status === 401 && mounted && workspaceSavedState.isActive(accountId))
			workspaceSavedState.expire();
		if (!response.ok) {
			const body = await response.json().catch(() => null);
			throw new Error(
				body?.message ??
					language.t('message.Request.failed.p0.Try.again', { p0: String(response.status) })
			);
		}
		return response.json();
	}

	function report(cause: unknown) {
		failure =
			cause instanceof Error
				? language.message(cause.message)
				: language.t('ui.The.request.failed.Try.again');
	}

	async function openSession(id: string) {
		if (!id) return;
		busy = true;
		failure = '';
		try {
			await goto(`/mtg/scan?session=${encodeURIComponent(id)}`);
		} catch (cause) {
			report(cause);
		} finally {
			busy = false;
		}
	}

	async function createSession() {
		const write = workspaceSavedState.beginWrite(['scan']);
		busy = true;
		failure = '';
		try {
			const created = await request<{ session: ScanSession }>(`${api}/scan/sessions`, {
				method: 'POST'
			});
			if (write.current() && mounted) await openSession(created.session.id);
		} catch (cause) {
			if (write.current() && mounted) report(cause);
		} finally {
			write.complete();
			if (write.current() && mounted) busy = false;
		}
	}

	async function refresh() {
		subscription?.invalidate();
	}

	async function upload() {
		const file = files?.[0];
		if (!session || !file) return;
		failure = '';
		message = '';
		if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size) {
			failure = language.t('ui.Choose.a.nonempty.JPEG.PNG.or.WebP.photo');
			return;
		}
		const write = workspaceSavedState.beginWrite(['scan']);
		const sessionId = session.id;
		busy = true;
		try {
			const uploaded = await request<{ artifact: { id: string } }>(
				`${api}/scan/sessions/${sessionId}/frames`,
				{ method: 'POST', headers: { 'Content-Type': file.type }, body: file }
			);
			if (!write.current() || !mounted || session?.id !== sessionId) return;
			clearPreview();
			previewArtifactId = uploaded.artifact.id;
			previewUrl = URL.createObjectURL(file);
			message = language.t('ui.Photo.uploaded.Review.the.printing.before.adding.it.to.inventory');
		} catch (cause) {
			if (write.current() && mounted && session?.id === sessionId) report(cause);
		} finally {
			write.complete();
			if (write.current() && mounted && session?.id === sessionId) busy = false;
		}
	}

	async function search() {
		if (query.trim().length < 2) return;
		const generation = ++searchGeneration;
		searching = true;
		failure = '';
		hits = [];
		try {
			const response = await request<{ hits: CardDocument[] }>(
				`${api}/catalog/search?q=${encodeURIComponent(query.trim())}&limit=20`
			);
			if (mounted && workspaceSavedState.isActive(accountId) && generation === searchGeneration) {
				hits = response.hits;
				searched = true;
			}
		} catch (cause) {
			if (mounted && workspaceSavedState.isActive(accountId) && generation === searchGeneration)
				report(cause);
		} finally {
			if (mounted && workspaceSavedState.isActive(accountId) && generation === searchGeneration)
				searching = false;
		}
	}

	function choosePrinting(card: CardDocument) {
		reviewArtifactId = artifact?.id;
		const candidate = candidates.find((entry) => entry.catalogCardId === card.id);
		selected = {
			catalogCardId: card.id,
			canonicalCardId: card.oracle_id,
			oracleId: card.oracle_id,
			name: card.name,
			setCode: card.set_code,
			collectorNumber: card.collector_number,
			imageUri: card.image_uri_small || card.image_uri,
			similarityScore: candidate?.similarityScore ?? 0,
			ocrScore: candidate?.ocrScore ?? 0,
			finalScore: candidate?.finalScore ?? 0,
			matchReason: candidate?.matchReason ?? 'manual_review'
		};
		if (finish === 'foil' && !card.is_foil_available) finish = 'nonfoil';
		if (finish === 'nonfoil' && !card.is_nonfoil_available && card.is_foil_available)
			finish = 'foil';
		confirmed = false;
	}

	async function chooseCard(oracleId: string, preferredId?: string) {
		const generation = ++searchGeneration;
		searching = true;
		failure = '';
		confirmed = false;
		try {
			const response = await request<{ hits: CardDocument[]; estimatedTotalHits: number }>(
				`${api}/catalog/cards/${encodeURIComponent(oracleId)}/printings`
			);
			if (!mounted || !workspaceSavedState.isActive(accountId) || generation !== searchGeneration)
				return;
			printings = response.hits;
			printingCount = response.estimatedTotalHits;
			const choice = printings.find((card) => card.id === preferredId) ?? printings[0];
			if (!choice) {
				failure = language.t('ui.No.printings.found.for.this.card');
				return;
			}
			choosePrinting(choice);
			hits = [];
			searched = false;
		} catch (cause) {
			if (mounted && workspaceSavedState.isActive(accountId) && generation === searchGeneration)
				report(cause);
		} finally {
			if (mounted && workspaceSavedState.isActive(accountId) && generation === searchGeneration)
				searching = false;
		}
	}

	async function morePrintings() {
		if (!selected) return;
		const selectedOracle = selected.oracleId,
			generation = ++searchGeneration;
		searching = true;
		failure = '';
		try {
			const response = await request<{ hits: CardDocument[]; estimatedTotalHits: number }>(
				`${api}/catalog/cards/${encodeURIComponent(selected.oracleId)}/printings?limit=100&offset=${printings.length}`
			);
			if (
				!mounted ||
				!workspaceSavedState.isActive(accountId) ||
				generation !== searchGeneration ||
				selected?.oracleId !== selectedOracle
			)
				return;
			printings = [...printings, ...response.hits];
			printingCount = response.hits.length ? response.estimatedTotalHits : printings.length;
		} catch (cause) {
			if (mounted && workspaceSavedState.isActive(accountId) && generation === searchGeneration)
				report(cause);
		} finally {
			if (mounted && workspaceSavedState.isActive(accountId) && generation === searchGeneration)
				searching = false;
		}
	}

	async function commit() {
		if (!confirmed || !selected || !session || !artifact || !validQuantity || !editable) return;
		const write = workspaceSavedState.beginWrite(['scan', 'inventory']);
		const sessionId = session.id;
		busy = true;
		failure = '';
		message = '';
		try {
			const intent = {
				sessionId: session.id,
				items: [
					{
						scanArtifactId: artifact.id,
						catalogCardId: selected.catalogCardId,
						quantity,
						finish,
						condition
					}
				]
			};
			const key = JSON.stringify(intent);
			if (!pendingCommit || pendingCommit.key !== key)
				pendingCommit = {
					key,
					body: JSON.stringify({ requestId: `scan-review:${crypto.randomUUID()}`, ...intent })
				};
			const attemptedQuantity = quantity,
				attemptedName = selected.name;
			await saved.commit(pendingCommit.body);
			if (!mounted || !write.current() || session?.id !== sessionId) return;
			pendingCommit = null;
			result = { ...result!, session: { ...session, status: 'committed' } };
			confirmed = false;
			message = language.t('message.Added.p0.p1.of.p2.to.inventory', {
				p0: String(attemptedQuantity),
				p1: String(attemptedQuantity === 1 ? language.t('unit.copy') : language.t('unit.copies')),
				p2: String(attemptedName)
			});
			subscription?.invalidate();
		} catch (cause) {
			if (mounted && write.current() && session?.id === sessionId) report(cause);
		} finally {
			write.complete();
			if (mounted && write.current() && session?.id === sessionId) busy = false;
		}
	}
</script>

<div class="workspace-container space-y-6 text-sm">
	<SavedStateStatus resource={subscription} />
	{#if changedPhoto}<p role="alert">
			{language.t('ui.The.saved.photo.changed.Your.selection.is.retained.for.review')}
		</p>
		<button
			class="btn btn-secondary"
			type="button"
			disabled={busy}
			onclick={() => {
				selected = null;
				reviewArtifactId = artifact?.id;
				confirmed = false;
			}}
		>
			{language.t('ui.Review.current.photo')}
		</button>{/if}
	{#if unavailable}<p role="alert">
			{language.t(
				'ui.This.saved.scan.is.unavailable.Your.choices.are.kept.but.cannot.be.submitted'
			)}
		</p>{/if}
	<div class="flex flex-wrap items-center justify-between gap-3">
		<div class="page-title">
			<h1>{language.t('ui.Scan')}</h1>
		</div>
		<button class="btn btn-primary" disabled={busy} onclick={createSession}>
			<Plus size={16} aria-hidden="true" class="shrink-0" />{language.t('ui.New.scan')}
		</button>
	</div>

	{#if failure}<p role="alert" class="rounded border border-error p-3 text-text-primary">
			{failure}
		</p>{/if}
	<p role="status" class:sr-only={!message}>{message}</p>
	{#if readFailure}<div role="alert" class="space-y-2">
			<p>{readFailure}</p>
			<button class="btn btn-secondary" disabled={busy} onclick={refresh}>
				{language.t('ui.Retry.saved.scan.details')}
			</button>
		</div>{/if}
	{#if !session}
		<p class="text-text-secondary">
			{language.t('ui.Start.a.scan.to.upload.and.review.a.card.photo')}
		</p>
	{:else}
		<div class="flex flex-wrap items-center gap-3 text-text-secondary">
			<span>{language.message(session.status.replaceAll('_', ' '))}</span>
		</div>
		{#if session.status === 'open'}
			<form
				class="surface-card space-y-3 p-4"
				onsubmit={(event) => {
					event.preventDefault();
					upload();
				}}
			>
				<label for="scan-photo" class="block">{language.t('ui.Card.photo')}</label>
				<input
					id="scan-photo"
					type="file"
					accept="image/jpeg,image/png,image/webp"
					bind:files
					required
					disabled={busy}
					class="block w-full text-sm"
					aria-describedby="scan-upload-help"
				/>
				<p id="scan-upload-help" class="text-text-secondary">
					{language.t('ui.One.card.photo.per.session.Choose.a.JPEG.PNG.or.WebP.image')}
				</p>
				<button class="btn btn-primary" disabled={busy || !files?.length}>
					{busy ? 'Uploading...' : language.t('ui.Upload.photo')}
				</button>
			</form>
		{/if}
		{#if artifact}
			<div class="grid items-start gap-6 md:grid-cols-[minmax(180px,280px)_1fr]">
				<div class="surface-card space-y-3 p-4">
					{#if previewUrl && previewArtifactId === artifact.id}
						<img
							src={previewUrl}
							alt={language.t('ui.Original.card.submitted.for.review')}
							class="max-h-[420px] w-full rounded object-contain"
						/>
					{/if}

					{#if candidates.length === 0}<p class="text-text-secondary">
							{language.t(
								'ui.No.recognition.candidates.Search.the.catalog.to.select.the.printing.manually'
							)}
						</p>{/if}
					{#each candidates as candidate}
						<button
							class="btn btn-secondary w-full flex-col items-start text-left"
							disabled={busy || searching || !editable}
							onclick={() =>
								chooseCard(
									candidate.oracleId || candidate.canonicalCardId,
									candidate.catalogCardId
								)}
						>
							<span>{candidate.name}</span><span class="text-xs">
								{language.t('sentence.p0.p1.Score.p2.100', {
									p0: String(candidate.setCode.toUpperCase()),
									p1: String(candidate.collectorNumber),
									p2: String(candidate.finalScore)
								})}
							</span>
						</button>
					{/each}
				</div>
				<div class="space-y-4">
					{#if editable}
						<form
							class="flex items-end gap-2"
							onsubmit={(event) => {
								event.preventDefault();
								search();
							}}
						>
							<div class="min-w-0 flex-1">
								<label for="scan-search" class="mb-1 block">
									{language.t('ui.Find.card')}
								</label><input
									id="scan-search"
									class="input w-full"
									bind:value={query}
									minlength="2"
									required
									disabled={busy || searching}
								/>
							</div>
							<button
								class="btn btn-secondary"
								disabled={busy || searching || query.trim().length < 2}
							>
								{searching ? language.t('ui.Searching') : language.t('ui.Search')}
							</button>
						</form>
						{#if searched && !hits.length}<p role="status" class="text-text-secondary">
								{language.t('ui.No.cards.found.Try.another.name')}
							</p>{/if}
						{#if hits.length}
							<ul class="surface-card max-h-64 overflow-y-auto divide-y divide-(--color-border)">
								{#each hits as card}<li>
										<button
											class="min-h-11 w-full px-3 py-2 text-left hover:bg-(--color-border) md:min-h-10"
											disabled={busy || searching}
											onclick={() => chooseCard(card.oracle_id, card.id)}
										>
											{card.name}
											<span class="text-text-secondary">
												{card.set_code.toUpperCase()} #{card.collector_number}
											</span>
										</button>
									</li>{/each}
							</ul>
						{/if}
					{/if}
					{#if selected}
						<form
							class="surface-card space-y-4 p-4"
							onsubmit={(event) => {
								event.preventDefault();
								commit();
							}}
						>
							<div class="flex items-start gap-3">
								{#if selected.imageUri}<img
										src={cardImageSrc(selected.imageUri)}
										{@attach cachedCardImage(selected.imageUri)}
										alt={selected.name}
										class="w-20 rounded"
									/>{/if}
								<p>
									{selected.name}<span class="mt-1 block text-text-secondary">
										{selected.setCode.toUpperCase()} #{selected.collectorNumber}
									</span>
								</p>
							</div>
							<fieldset
								disabled={busy || searching || !editable}
								class="space-y-4"
								oninput={() => {
									confirmed = false;
								}}
							>
								<legend class="sr-only">{language.t('ui.Printing.and.inventory.details')}</legend>
								{#if printings.length}
									<div>
										<label for="scan-printing" class="mb-1 block">
											{language.t('ui.Printing')}
										</label><Select
											id="scan-printing"
											label={language.t('ui.Printing')}
											value={selected.catalogCardId}
											disabled={busy || searching || !editable}
											options={printings.map((card) => ({
												value: card.id,
												label: `${card.set_name} · ${card.set_code.toUpperCase()} #${card.collector_number} · ${card.lang}`
											}))}
											onchange={(value) => {
												confirmed = false;
												const card = printings.find((entry) => entry.id === value);
												if (card) choosePrinting(card);
											}}
										/>
									</div>
									{#if printingCount > printings.length}<button
											type="button"
											class="btn btn-secondary"
											onclick={morePrintings}
										>
											{language.t('sentence.Load.more.printings.p0.of.p1', {
												p0: String(printings.length),
												p1: String(printingCount)
											})}
										</button>{/if}
								{/if}
								<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
									<div>
										<label for="scan-quantity" class="mb-1 block">
											{language.t('ui.Quantity')}
										</label><input
											id="scan-quantity"
											class="input w-full"
											type="number"
											min="1"
											max="2147483647"
											step="1"
											bind:value={quantity}
											required
										/>
									</div>
									<div>
										<label for="scan-finish" class="mb-1 block">
											{language.t('ui.Finish')}
										</label><Select
											id="scan-finish"
											label={language.t('ui.Finish')}
											bind:value={finish}
											disabled={busy || searching || !editable}
											onchange={() => (confirmed = false)}
											options={[
												{
													value: 'nonfoil',
													label: language.t('notice.Nonfoil'),
													disabled: selectedPrinting?.is_nonfoil_available === false
												},
												{
													value: 'foil',
													label: language.t('notice.Foil'),
													disabled: selectedPrinting?.is_foil_available === false
												}
											]}
										/>
									</div>
									<div>
										<label for="scan-condition" class="mb-1 block">
											{language.t('ui.Condition')}
										</label><Select
											id="scan-condition"
											label={language.t('ui.Condition')}
											bind:value={condition}
											disabled={busy || searching || !editable}
											onchange={() => (confirmed = false)}
											options={conditions.map(([value, label]) => ({ value, label }))}
										/>
									</div>
								</div>
							</fieldset>
							{#if editable}
								<label class="flex items-start gap-2">
									<input
										type="checkbox"
										bind:checked={confirmed}
										disabled={busy || searching}
										class="mt-1 accent-(--color-primary)"
									/><span>
										{language.t(
											'sentence.I.checked.the.printing.finish.condition.and.quantity.Add.p0.p1.to.inventory',
											{
												p0: String(quantity),
												p1: String(
													quantity === 1 ? language.t('unit.copy') : language.t('unit.copies')
												)
											}
										)}
									</span>
								</label>
								<button
									class="btn btn-primary"
									disabled={busy || searching || !confirmed || !validQuantity}
								>
									<Plus size={16} aria-hidden="true" class="shrink-0" />{busy
										? language.t('notice.Adding')
										: language.t('ui.Confirm.and.add.to.inventory')}
								</button>
							{/if}
						</form>
					{/if}
					{#if session.status === 'committed'}<p role="status">
							{language.t('ui.This.scan.has.been.added.to.inventory')}
							<a href="/mtg/inventory" class="text-(--color-primary)-bright underline">
								{language.t('ui.Open.inventory')}
							</a>
						</p>{/if}
				</div>
			</div>
		{/if}
	{/if}
	<div
		class="scan-sessions grid grid-cols-1 items-end gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
	>
		<div class="min-w-0">
			<label for="scan-session" class="mb-1 block">{language.t('ui.Recent.scans')}</label>
			<Select
				id="scan-session"
				label={language.t('ui.Session')}
				placeholder={recentSessions.length
					? language.t('ui.Choose.a.scan')
					: language.t('ui.No.scans.yet')}
				value={session?.id ?? ''}
				disabled={busy}
				onchange={openSession}
				options={recentSessions.map((entry) => ({
					value: entry.id,
					label: `${new Date(entry.createdAt).toLocaleString(language.locale, { dateStyle: 'short', timeStyle: 'short' })} · ${language.message((entry.id === session?.id ? session.status : entry.status).replaceAll('_', ' '))}`
				}))}
			/>
		</div>
		<details class="scan-recovery">
			<summary>{language.t('ui.Open.by.session.ID')}</summary>
			<form
				class="mt-3 flex min-w-0 items-end gap-2"
				onsubmit={(event) => {
					event.preventDefault();
					openSession(sessionInput.trim());
				}}
			>
				<div class="min-w-0 flex-1">
					<label for="scan-session-id" class="mb-1 block">
						{language.t('ui.Session.ID')}
					</label><input
						id="scan-session-id"
						class="input w-full font-mono"
						bind:value={sessionInput}
						required
						disabled={busy}
					/>
				</div>
				<button class="btn btn-secondary" disabled={busy}>{language.t('ui.Open')}</button>
			</form>
		</details>
		{#if session}<button class="btn btn-secondary" disabled={busy} onclick={refresh}>
				{language.t('ui.Refresh')}
			</button>{/if}
	</div>
</div>

<style>
	.scan-sessions {
		padding-top: 1rem;
		border-top: 1px solid var(--color-border);
		font-size: var(--text-body-compact);
		line-height: var(--text-body-compact--line-height);
	}
	.scan-recovery summary {
		cursor: pointer;
		min-height: 44px;
		display: flex;
		align-items: center;
		text-decoration: underline;
		text-underline-offset: 4px;
	}
</style>
