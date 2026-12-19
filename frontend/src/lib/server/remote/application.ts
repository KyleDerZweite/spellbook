import type { AuthUser, SessionInfo } from '@spellbook/contracts/auth.ts';
import type { QrAuthApplication } from '@spellbook/contracts/auth-qr.ts';
import type { LinkedDevice, LinkedDeviceList } from '@spellbook/contracts/devices.ts';
import type { CatalogApplication } from '@spellbook/contracts/catalog.ts';
import type { InventoryApplication } from '@spellbook/contracts/inventory.ts';
import type { InventoryValueApplication } from '@spellbook/contracts/inventory-value.ts';
import type { DecksApplication } from '@spellbook/contracts/decks.ts';
import type { ProfileApplication } from '@spellbook/contracts/profile.ts';
import type { DashboardApplication } from '@spellbook/contracts/dashboard.ts';
import type { WebCommandInputs, WebCommandOutputs } from '@spellbook/contracts/web.ts';
import type {
	ConnectedAgentGrantList,
	OAuthAuthorizationDecision,
	OAuthAuthorizationPreview
} from '#lib/oauth/types.ts';
import { normalizeInventoryQuery } from '@spellbook/contracts/inventory-query.ts';
import { parseCatalogSearchRequest } from '@spellbook/contracts/catalog-query.ts';
import { ValidationError } from '@spellbook/contracts/validation.ts';
import { RemoteError } from './errors.ts';
import { queryPath, type RemoteClient } from './client.ts';

const base = '/api/v1/mtg';
const id = encodeURIComponent;

/** Named web use cases map to REST or the closed receipt-compatible web commands. */
export function createRemoteApplication(client: () => RemoteClient) {
	function command<K extends keyof WebCommandInputs>(operation: K, input: WebCommandInputs[K]) {
		return client().request<WebCommandOutputs[K]>('/api/v1/mtg/commands', {
			method: 'POST',
			body: { operation, input },
			domain: operation.startsWith('inventory.') ? 'inventory' : 'decks'
		});
	}
	const catalog: Pick<
		CatalogApplication,
		'searchCatalog' | 'searchCatalogRequest' | 'getPrintings' | 'getCatalogPrinting'
	> = {
		searchCatalog: (query, limit = 20, offset = 0) =>
			catalog.searchCatalogRequest(parseCatalogSearchRequest({ query, limit, offset })),
		searchCatalogRequest: (input) =>
			client().request('/api/v1/mtg/catalog/search', { method: 'POST', body: input }),
		getPrintings: (oracleId, limit = 100, offset = 0) =>
			client().request(
				queryPath(`/api/v1/mtg/catalog/cards/${id(oracleId)}/printings`, { limit, offset })
			),
		async getCatalogPrinting(printingId) {
			try {
				return await client().request(`/api/v1/mtg/catalog/printings/${id(printingId)}`);
			} catch (cause) {
				if (cause instanceof RemoteError && cause.status === 404)
					throw new ValidationError(cause.message);
				throw cause;
			}
		}
	};
	const inventory: Pick<
		InventoryApplication,
		| 'page'
		| 'getEntry'
		| 'locate'
		| 'add'
		| 'patchEntry'
		| 'remove'
		| 'createGroup'
		| 'renameGroup'
		| 'deleteGroup'
		| 'replaceMemberships'
	> = {
		page: (_actor, input, revision) =>
			client().request(
				queryPath(
					`${base}/inventory`,
					{ ...normalizeInventoryQuery(input), revision },
					{ sets: 'set' }
				),
				{ domain: 'inventory', revisionResult: true }
			),
		getEntry: (_actor, entryId) =>
			client().request(`${base}/inventory/${id(entryId)}`, {
				domain: 'inventory',
				allowNotFound: true
			}),
		locate: (_actor, input, entryId, revision) =>
			client().request(
				queryPath(
					`${base}/inventory/${id(entryId)}/location`,
					{ ...normalizeInventoryQuery(input), revision },
					{ sets: 'set' }
				),
				{ domain: 'inventory', revisionResult: true }
			),
		add: (_actor, { source, ...input }) => {
			webSource(source);
			return command('inventory.add', input);
		},
		patchEntry: (_actor, { source, ...input }) => {
			webSource(source);
			return command('inventory.patchEntry', input);
		},
		remove: (_actor, { source, ...input }) => {
			webSource(source);
			return command('inventory.remove', input);
		},
		createGroup: (_actor, input) =>
			client().request(`${base}/inventory/groups`, {
				method: 'POST',
				body: input,
				domain: 'inventory'
			}),
		renameGroup: (_actor, { groupId, ...input }) =>
			client().request(`${base}/inventory/groups/${id(groupId)}`, {
				method: 'PATCH',
				body: input,
				domain: 'inventory'
			}),
		deleteGroup: (_actor, { groupId, ...input }) =>
			client().request(`${base}/inventory/groups/${id(groupId)}`, {
				method: 'DELETE',
				body: input,
				domain: 'inventory'
			}),
		replaceMemberships: (_actor, { entryId, ...input }) =>
			client().request(`${base}/inventory/${id(entryId)}/groups`, {
				method: 'PUT',
				body: input,
				domain: 'inventory'
			})
	};
	type WebDecks = Pick<
		DecksApplication,
		| 'getDeck'
		| 'getDeckLibrary'
		| 'search'
		| 'ownership'
		| 'getDeckChoices'
		| 'createDeckRecord'
		| 'updateDeck'
		| 'deleteDeck'
		| 'getDeckLegality'
		| 'exportDecklist'
		| 'previewMtgImport'
		| 'addCatalogCardToDeck'
		| 'changeDeckPrinting'
		| 'importIntoDeck'
		| 'importTextDeck'
		| 'updateDeckCard'
		| 'removeDeckCard'
		| 'discoverReferenceDecks'
		| 'copyReferenceDeck'
	>;
	const decks: WebDecks = {
		getDeck: (_actor, deckId) =>
			client().request(
				queryPath(`${base}/decks/${id(deckId)}`, { selectedOnly: true, includeLegality: false }),
				{ domain: 'decks' }
			),
		getDeckLibrary: (_actor, input) =>
			client().request(
				queryPath(`${base}/deck-library`, input, {
					query: 'dirQ',
					format: 'dirFormat',
					sort: 'dirSort',
					ownership: 'dirOwnership'
				}),
				{ domain: 'decks' }
			),
		search: (_actor, q) =>
			client().request(queryPath(`${base}/decks/search`, { q }), { domain: 'decks' }),
		ownership: (_actor, canonicalCardId) =>
			client().request(queryPath(`${base}/decks/ownership`, { canonicalCardId }), {
				domain: 'decks'
			}),
		getDeckChoices: (_actor, input) =>
			client().request(queryPath(`${base}/decks/choices`, input), { domain: 'decks' }),
		createDeckRecord: (_actor, input) => {
			if (input.game !== 'mtg') throw new ValidationError('Unsupported game');
			return command('decks.createRecord', { ...input, game: 'mtg' });
		},
		updateDeck: (_actor, { deckId, ...input }) =>
			client().request(`${base}/decks/${id(deckId)}`, {
				method: 'PATCH',
				body: input,
				domain: 'decks'
			}),
		deleteDeck: async (_actor, deckId) => {
			await client().request(`${base}/decks/${id(deckId)}`, { method: 'DELETE', domain: 'decks' });
		},
		getDeckLegality: async (_actor, deckId) => {
			const { warnings, deckDocuments } = await client().request<
				Awaited<ReturnType<WebDecks['getDeckLegality']>>
			>(queryPath(`${base}/decks/${id(deckId)}`, { selectedOnly: true }), { domain: 'decks' });
			return { warnings, deckDocuments };
		},
		exportDecklist: (_actor, deckId, format = 'arena') =>
			client().request(queryPath(`${base}/decks/${id(deckId)}/export`, { format }), {
				text: true,
				domain: 'decks'
			}),
		importTextDeck: (_actor, input) =>
			client().request(`${base}/decks/import/commit`, {
				method: 'POST',
				body: input,
				domain: 'decks'
			}),
		previewMtgImport: (_actor, text, format = '') =>
			client().request(`${base}/decks/import/preview`, {
				method: 'POST',
				body: { text, format },
				domain: 'decks'
			}),
		addCatalogCardToDeck: (_actor, input) => command('decks.addCatalogCard', input),
		changeDeckPrinting: (_actor, input) => command('decks.changePrinting', input),
		importIntoDeck: (_actor, input) => command('decks.importInto', input),
		updateDeckCard: (_actor, entryId, quantity, role, requestId, delta, source) => {
			webSource(source);
			return command('decks.updateCard', {
				entryId,
				requestId,
				...(quantity === undefined ? {} : { quantity }),
				...(role === undefined ? {} : { role }),
				...(delta === undefined ? {} : { delta })
			});
		},
		removeDeckCard: (_actor, entryId, requestId, source) => {
			webSource(source);
			return command('decks.removeCard', { entryId, requestId });
		},
		discoverReferenceDecks: (_actor, input = {}) =>
			client().request(
				queryPath(`${base}/decks/discovery`, {
					format: input.format || undefined,
					colors: input.colors?.length ? input.colors : undefined,
					source: input.source || undefined,
					q: input.query || undefined,
					maxMissingCost:
						input.maxMissingCost === null || input.maxMissingCost === undefined
							? undefined
							: input.maxMissingCost,
					minOwnership:
						input.minOwnership === null || input.minOwnership === undefined
							? undefined
							: input.minOwnership,
					inventoryMode: input.inventoryMode,
					sort: input.sort,
					limit: input.limit,
					offset: input.offset
				}),
				{ domain: 'decks' }
			),
		copyReferenceDeck: (_actor, referenceDeckId) =>
			client().request(`${base}/decks/discovery/${id(referenceDeckId)}/copy`, {
				method: 'POST',
				domain: 'decks'
			})
	};
	const profile: ProfileApplication = {
		get: () => client().request('/api/v1/account/profile'),
		patch: (_actor, input) =>
			client().request('/api/v1/account/profile', { method: 'PATCH', body: input })
	};
	const dashboard: DashboardApplication = { get: () => client().request('/api/v1/mtg/dashboard') };
	const inventoryValues: InventoryValueApplication = {
		current: () => client().request(`${base}/inventory/value`),
		history: (_actor, input) =>
			client().request(queryPath(`${base}/inventory/value-history`, input as object | undefined))
	};
	const qr: Pick<QrAuthApplication, 'inspect' | 'decide'> = {
		inspect: (_actor, code) =>
			client().request(`/api/v1/auth/qr/requests/${id(code)}`, { domain: 'qr' }),
		decide: (_actor, code, decision, _address, confirmed) =>
			client().request(`/api/v1/auth/qr/requests/${id(code)}/decision`, {
				method: 'POST',
				body: confirmed === undefined ? { decision } : { decision, confirmed },
				domain: 'qr'
			})
	};
	const devices = {
		list: () => client().request<LinkedDeviceList>('/api/v1/account/devices'),
		rename: (deviceId: string, name: string) =>
			client().request<LinkedDevice>(`/api/v1/account/devices/${id(deviceId)}`, {
				method: 'PATCH',
				body: { name }
			}),
		revoke: (deviceId: string) =>
			client().request<void>(`/api/v1/account/devices/${id(deviceId)}`, { method: 'DELETE' })
	};
	const oauth = {
		authorizePreview: (search: string) =>
			client().request<OAuthAuthorizationPreview>(`/oauth2/authorize${search}`),
		authorizeDecision: (input: OAuthAuthorizationDecision) =>
			client().request<{ redirectTo: string }>('/oauth2/authorize', {
				method: 'POST',
				body: input
			}),
		listGrants: () => client().request<ConnectedAgentGrantList>('/api/v1/account/oauth/grants'),
		revokeGrant: (grantId: string) =>
			client().request<void>(`/api/v1/account/oauth/grants/${id(grantId)}`, {
				method: 'DELETE'
			})
	};
	const auth = {
		qr,
		async inspectSession(token: string | undefined): Promise<SessionInfo | null> {
			if (!token) return null;
			try {
				return await client().request<SessionInfo>('/api/v1/auth/session', { token });
			} catch (cause) {
				if (cause instanceof RemoteError && cause.status === 401) return null;
				throw cause;
			}
		},
		async validateSession(token: string | undefined): Promise<AuthUser | null> {
			return (await auth.inspectSession(token))?.user ?? null;
		},
		async revokeSession(token: string | undefined): Promise<void> {
			if (token)
				await client().request('/api/v1/auth/logout', { method: 'POST', token, bearer: true });
		}
	};
	return { catalog, inventory, decks, profile, dashboard, inventoryValues, devices, oauth, auth };
}

function webSource(source: string | undefined) {
	if (source !== undefined && source !== 'web') throw new ValidationError('Unsupported web source');
}
