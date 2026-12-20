// Generated from contracts/openapi.json by npm run generate:api.
export interface paths {
    "/api/v1/auth/login": {
        parameters?: never;
        get?: never;
        post: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["LoginRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["AuthSession"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                429: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/auth/logout": {
        parameters?: never;
        get?: never;
        post: {
            responses: {
                204: Record<never, never>;
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/auth/session": {
        parameters?: never;
        get: {
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["SessionInfo"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post?: never;
        patch?: never;
        delete?: never;
    };
    "/api/v1/auth/qr/requests": {
        parameters?: never;
        get?: never;
        post: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["QrCreateRequest"];
                };
            };
            responses: {
                201: {
                    content: {
                        "application/json": components["schemas"]["QrCreated"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                404: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                429: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/auth/qr/requests/{code}": {
        parameters: {
            path: {
                code: string;
            };
        };
        get: {
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["QrRequestInfo"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                404: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                429: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post?: never;
        patch?: never;
        delete?: never;
    };
    "/api/v1/auth/qr/requests/{code}/decision": {
        parameters: {
            path: {
                code: string;
            };
        };
        get?: never;
        post: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["QrDecisionRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["QrRequestInfo"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                404: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                429: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/auth/qr/links/claim": {
        parameters?: never;
        get?: never;
        post: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["QrLinkClaimRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["QrLinkClaimed"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                404: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                429: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/auth/qr/token": {
        parameters?: never;
        get?: never;
        post: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["QrTokenRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["QrTokenResult"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                404: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                429: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/catalog/search": {
        parameters?: never;
        get: {
            parameters: {
                query?: {
                    q?: string;
                    limit?: number;
                    offset?: number;
                    lang?: Array<"de" | "en" | "es" | "fr" | "it" | "pt" | "ja" | "ko" | "ru" | "zhs" | "zht" | "he" | "la" | "grc" | "ar" | "sa" | "ph" | "qya" | "dw" | "tlh">;
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["SearchResponse"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["CatalogSearchRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["SearchResponse"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/catalog/printings/{printingId}": {
        parameters: {
            path: {
                printingId: string;
            };
        };
        get: {
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["CardDocument"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post?: never;
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/catalog/cards/{oracleId}/printings": {
        parameters: {
            path: {
                oracleId: string;
            };
        };
        get: {
            parameters: {
                query?: {
                    limit?: number;
                    offset?: number;
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["SearchResponse"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post?: never;
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/inventory": {
        parameters?: never;
        get: {
            parameters: {
                query?: {
                    q?: string;
                    finish?: "all" | "foil" | "nonfoil";
                    condition?: "all" | "NM" | "LP" | "MP" | "HP" | "DMG";
                    sort?: "name" | "set" | "newest";
                    dir?: "asc" | "desc";
                    variant?: "finish" | "condition" | "quantity" | null;
                    variantDir?: "asc" | "desc";
                    view?: "cards" | "groups";
                    group?: string | null;
                    offset?: number;
                    limit?: number;
                    set?: Array<string>;
                    page?: number;
                    revision?: string;
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["InventoryPage"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                404: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["InventoryRevisionChanged"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["InventoryBatchRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["InventoryAcknowledgement"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/inventory/{entryId}": {
        parameters: {
            path: {
                entryId: string;
            };
        };
        get?: never;
        post?: never;
        patch: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["InventoryEntryUpdate"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["InventoryAcknowledgement"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"] | components["schemas"]["AllocationConflictResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["InventoryRemoveRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["InventoryAcknowledgement"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
    };
    "/api/v1/mtg/inventory/groups": {
        parameters?: never;
        get: {
            parameters: {
                query?: {
                    offset?: number;
                    limit?: number;
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": {
                            revision: string;
                            groups: Array<components["schemas"]["InventoryGroupCount"]>;
                            count: number;
                        };
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post?: never;
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/physical-boxes": {
        parameters?: never;
        get: {
            responses: {
                200: {
                    content: {
                        "application/json": Array<components["schemas"]["PhysicalBox"]>;
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post?: never;
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/cardstation/devices": {
        parameters?: never;
        get: {
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["CardstationDeviceList"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post?: never;
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/cardstation/devices/{deviceId}/commands": {
        parameters?: never;
        get?: never;
        post: {
            parameters: {
                path: {
                    deviceId: string;
                };
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["CardstationCommandRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["CardstationCommandResult"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                404: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/deck-library": {
        parameters?: never;
        get: {
            parameters: {
                query?: {
                    dirQ?: string;
                    dirFormat?: string;
                    dirSort?: "updated:desc" | "name:asc" | "name:desc";
                    offset?: number;
                    limit?: number;
                    expectedRevision?: string;
                    dirOwnership?: "all" | "complete" | "in-progress";
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["DeckLibraryPage"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post?: never;
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/decks": {
        parameters?: never;
        get?: never;
        post: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["DeckWriteRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": Array<components["schemas"]["Deck"]>;
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/decks/choices": {
        parameters?: never;
        get: {
            parameters: {
                query?: {
                    query?: string;
                    offset?: number;
                    limit?: number;
                    selectedDeckId?: string;
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["DeckChoicePage"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post?: never;
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/decks/{deckId}": {
        parameters: {
            path: {
                deckId: string;
            };
        };
        get: {
            parameters: {
                query?: {
                    selectedOnly?: boolean;
                    includeLegality?: boolean;
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["DeckDetail"] | components["schemas"]["DeckSnapshot"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        post?: never;
        patch: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["DeckPatchRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["Deck"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                404: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["DescriptionConflict"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete: {
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["OkResponse"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
    };
    "/api/v1/mtg/decks/{deckId}/cards": {
        parameters: {
            path: {
                deckId: string;
            };
        };
        get?: never;
        post: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["DeckCardAddRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["DeckAcknowledgement"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        patch?: never;
        delete?: never;
    };
    "/api/v1/mtg/deck-cards/{entryId}": {
        parameters: {
            path: {
                entryId: string;
            };
        };
        get?: never;
        post?: never;
        patch: {
            requestBody: {
                content: {
                    "application/json": components["schemas"]["DeckCardUpdateRequest"];
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["DeckAcknowledgement"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                413: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                415: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete: {
            parameters: {
                query: {
                    requestId: string;
                };
            };
            responses: {
                200: {
                    content: {
                        "application/json": components["schemas"]["DeckAcknowledgement"];
                    };
                };
                400: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                401: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                403: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                409: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                500: {
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
    };
}
export interface components {
    schemas: {
        LoginRequest: {
            username: string;
            password: (string | "demo") & string;
        };
        AuthSession: {
            user: {
                accountId: string;
                username: string;
                email: string;
                avatarId: "wizard" | "knight" | "ranger" | "rogue" | "dragon" | "slime";
                artworkId: "grove" | "tide" | "ember" | "astral";
            };
            token: string;
            expiresAt: string;
        };
        ErrorResponse: {
            status: number;
            message: string;
            kind?: string;
        };
        SessionInfo: {
            readOnlyDemo?: true;
            user: components["schemas"]["ProfileUser"];
            expiresAt: string;
            device: components["schemas"]["SessionDevice"] | null;
        };
        ProfileUser: {
            accountId: string;
            username: string;
            email: string;
            avatarId: "wizard" | "knight" | "ranger" | "rogue" | "dragon" | "slime";
            artworkId: "grove" | "tide" | "ember" | "astral";
        };
        SessionDevice: {
            id: string;
            name: string | null;
            type: components["schemas"]["DeviceType"] | null;
        };
        DeviceType: "cardstation" | "scanner" | "other";
        QrCreateRequest: {
            kind: "browser" | "device";
            deviceName?: string | null;
            deviceType?: components["schemas"]["DeviceType"] | null;
        };
        QrCreated: {
            code: string;
            kind: "browser" | "device";
            expiresAt: string;
            interval: 3;
            verificationUri: string;
            requesterSecret?: string;
        };
        QrRequestInfo: {
            code: string;
            kind: "browser" | "device";
            status: "pending" | "approved" | "denied" | "expired" | "consumed";
            expiresAt: string;
            deviceName?: string | null;
            deviceType?: components["schemas"]["DeviceType"] | null;
            createdAt: string;
            comparisonCode?: string | null;
        };
        QrDecisionRequest: {
            decision: "approve" | "deny";
            confirmed?: boolean;
        };
        QrLinkClaimRequest: {
            code: string;
            deviceName: string;
            deviceType?: components["schemas"]["DeviceType"] | null;
        };
        QrLinkClaimed: {
            requesterSecret: string;
            comparisonCode: string;
            expiresAt: string;
            interval: 3;
        };
        QrTokenRequest: {
            code: string;
            requesterSecret?: string;
        };
        QrTokenResult: ({
            status: "pending" | "denied" | "expired" | "consumed";
        }) | {
            status: "authenticated";
            expiresAt: string;
            token?: string;
        };
        SearchResponse: {
            query: string;
            hits: Array<components["schemas"]["CardDocument"]>;
            estimatedTotalHits: number;
            processingTimeMs: number;
            generationId: string | null;
            facets?: components["schemas"]["CatalogFacets"];
            matchedPrintingTotal: number;
        };
        CardDocument: {
            id: string;
            oracle_id: string;
            name: string;
            printed_name?: string;
            normalized_name?: string;
            lang?: string;
            released_at?: string;
            layout?: string;
            mana_cost?: string;
            cmc?: number;
            type_line?: string;
            oracle_text?: string;
            colors?: Array<string>;
            color_identity?: Array<string>;
            keywords?: Array<string>;
            card_types?: Array<string>;
            power?: string;
            toughness?: string;
            rarity?: string;
            set_code?: string;
            set_name?: string;
            collector_number?: string;
            image_uri?: string;
            image_uri_small?: string;
            is_foil_available?: boolean;
            is_nonfoil_available?: boolean;
            legalities?: Record<string, string>;
            back_face_name?: string;
            back_face_image_uri?: string;
        };
        CatalogFacets: {
            colors: Record<string, number>;
            rarity: Record<string, number>;
            set_code: Record<string, number>;
        };
        CatalogSearchRequest: {
            query?: string;
            filters?: components["schemas"]["CatalogFilters"];
            limit?: number;
            offset?: number;
            sort?: "name:asc" | "name:desc";
            facets?: boolean;
        };
        CatalogFilters: {
            colors?: Array<"W" | "U" | "B" | "R" | "G" | "C">;
            colorIdentity?: Array<"W" | "U" | "B" | "R" | "G" | "C">;
            rarities?: Array<"common" | "uncommon" | "rare" | "mythic">;
            types?: Array<"Creature" | "Instant" | "Sorcery" | "Enchantment" | "Artifact" | "Planeswalker" | "Land" | "Battle" | "Kindred">;
            legalities?: Array<"standard" | "pioneer" | "modern" | "legacy" | "vintage" | "commander" | "pauper" | "brawl">;
            sets?: Array<string>;
            colorMatch?: components["schemas"]["ColorMatch"];
            languages?: Array<"de" | "en" | "es" | "fr" | "it" | "pt" | "ja" | "ko" | "ru" | "zhs" | "zht" | "he" | "la" | "grc" | "ar" | "sa" | "ph" | "qya" | "dw" | "tlh">;
        };
        ColorMatch: {
            field: "color" | "identity";
            any: Array<"W" | "U" | "B" | "R" | "G" | "C">;
            all: Array<"W" | "U" | "B" | "R" | "G" | "C">;
            not?: Array<"W" | "U" | "B" | "R" | "G" | "C">;
        };
        InventoryPage: {
            kind: "Page";
            query: components["schemas"]["InventoryWindowQuery"];
            queryKey: string;
            revision: string;
            entries: Array<components["schemas"]["InventoryWindowEntry"]>;
            memberships: Array<{
                entryId: string;
                groupId: string;
            }>;
            groups: Array<components["schemas"]["InventoryGroupCount"]>;
            groupPage: Array<components["schemas"]["InventoryGroupCount"]>;
            groupCount: number;
            matching: components["schemas"]["InventoryCounts"];
            totals: components["schemas"]["InventoryTotals"];
            sets: Array<{
                code: string;
                name: string;
            }>;
            setProgress: {
                setCode: string;
                ownedCanonicalCount: number;
                catalogCanonicalCount: number;
            } | null;
            viewedAt: string;
        };
        InventoryWindowQuery: {
            q: string;
            sets: Array<string>;
            finish: "all" | "foil" | "nonfoil";
            condition: "all" | "NM" | "LP" | "MP" | "HP" | "DMG";
            sort: "name" | "set" | "newest";
            dir: "asc" | "desc";
            variant: "finish" | "condition" | "quantity" | null;
            variantDir: "asc" | "desc";
            view: "cards" | "groups";
            group: string | null;
            offset: number;
            limit: number;
        };
        InventoryWindowEntry: {
            id: string;
            accountId: string;
            inventoryId: string;
            game: string;
            catalogCardId: string;
            canonicalCardId: string;
            name: string;
            setCode: string;
            imageUri: string;
            quantity: number;
            finish: "nonfoil" | "foil";
            condition: "NM" | "LP" | "MP" | "HP" | "DMG";
            notes: string;
            notesRevision: string;
            spellbookPosition: number;
            createdAt: string;
            updatedAt: string;
        };
        InventoryGroupCount: {
            id: string;
            name: string;
            entryCount: number;
            quantity: number;
        };
        InventoryCounts: {
            entryCount: number;
            copyCount: number;
        };
        InventoryTotals: {
            entryCount: number;
            copyCount: number;
            canonicalCardCount: number;
            foilEntryCount: number;
            setCount: number;
        };
        InventoryRevisionChanged: {
            kind: "RevisionChanged";
            revision: string;
        };
        InventoryBatchRequest: {
            requestId: string;
            source?: "mobile" | "web" | "import";
            items: Array<components["schemas"]["InventoryBatchItem"]>;
        };
        InventoryBatchItem: {
            catalogCardId: string;
            finish?: "nonfoil" | "foil";
            condition?: "NM" | "LP" | "MP" | "HP" | "DMG";
            quantity: number;
            notes?: string;
            notesRevision?: string;
        };
        InventoryAcknowledgement: {
            requestId: string;
            inventoryId: string | null;
            revision: string;
            changes: Array<{
                entryId: string;
                catalogCardId: string;
                finish: "nonfoil" | "foil";
                condition: "NM" | "LP" | "MP" | "HP" | "DMG";
                quantity: number;
                delta: number;
                notesRevision: string;
            }>;
            removedEntryIds: Array<string>;
            groups: Array<{
                groupId: string;
                name?: string;
            }>;
            removedGroupIds: Array<string>;
            memberships: Array<{
                entryId: string;
                groupIds: Array<string>;
            }>;
            import?: {
                resolvedCount: number;
                unresolvedCount: number;
                ambiguousCount: number;
            };
        };
        InventoryEntryUpdate: {
            requestId: string;
            quantity?: number;
            delta?: number;
            notes?: string;
            notesRevision?: string;
        };
        AllocationConflictResponse: {
            status: 409;
            kind: "AllocationConflict";
            message: string;
            allocatedQuantity: number;
            requestedQuantity: number;
        };
        InventoryRemoveRequest: {
            requestId: string;
            expectedQuantity: number;
        };
        PhysicalBox: {
            id: string;
            name: string;
            condition: components["schemas"]["PhysicalBoxCondition"] | null;
        };
        PhysicalBoxCondition: Array<({
            field: "printedColor";
            oneOf: Array<"white" | "blue" | "black" | "red" | "green" | "multicolor" | "colorless">;
        }) | ({
            field: "rarity";
            oneOf: Array<"common" | "uncommon" | "rare" | "mythic" | "special" | "bonus">;
        }) | {
            field: "setCode";
            oneOf: Array<string>;
        }>;
        CardstationDeviceList: {
            devices: Array<components["schemas"]["CardstationDeviceSummary"]>;
        };
        CardstationDeviceSummary: {
            deviceId: string;
            name: string | null;
            connectionState: "online" | "offline";
            connectedAt: string | null;
            lastSeenAt: string;
            snapshot: components["schemas"]["CardstationDeviceSnapshot"] | null;
        };
        CardstationDeviceSnapshot: {
            revision: number;
            phase: string;
            positionKnown: boolean;
            simulation: boolean;
            controlsEnabled: boolean;
            slots: Array<components["schemas"]["CardstationSlotSnapshot"]>;
            activeRule: components["schemas"]["CardstationSortRuleV1"] | null;
            job: components["schemas"]["CardstationJobSnapshot"] | null;
            updatedAt: string;
        };
        CardstationSlotSnapshot: {
            slot: number;
            label: string;
            boxId: string | null;
            boxName: string | null;
            cardCount: number;
            available: boolean;
            stale: boolean;
            observedAt: string | null;
        };
        CardstationSortRuleV1: {
            dsl: "spellbook.cardstation.sort";
            version: 1;
            name: string;
            rules: Array<{
                when: Array<({
                    field: "printedColor";
                    oneOf: Array<"white" | "blue" | "black" | "red" | "green" | "multicolor" | "colorless">;
                }) | ({
                    field: "rarity";
                    oneOf: Array<"common" | "uncommon" | "rare" | "mythic" | "special" | "bonus">;
                }) | {
                    field: "setCode";
                    oneOf: Array<string>;
                }>;
                slot: number;
            }>;
            fallbackSlot: number;
        };
        CardstationJobSnapshot: {
            jobId: string | null;
            status: "idle" | "running" | "paused" | "stopping" | "error";
            ruleName: string | null;
            processedCount: number;
            error: string | null;
        };
        CardstationCommandRequest: {
            type: "set_sort_rule";
            rule: components["schemas"]["CardstationSortRuleV1"];
        } | ({
            type: "start" | "pause" | "stop";
        });
        CardstationCommandResult: {
            commandId: string;
            deviceId: string;
            type: "set_sort_rule" | "start" | "pause" | "stop";
            status: "accepted" | "rejected";
            reason: string | null;
            revision: number | null;
            completedAt: string;
        };
        DeckLibraryPage: {
            query: components["schemas"]["DeckLibraryQuery"];
            queryKey: string;
            revision: string;
            offset: number;
            limit: number;
            matchingTotal: number;
            globalTotal: number;
            items: Array<components["schemas"]["DeckLibraryItem"]>;
        };
        DeckLibraryQuery: {
            query: string;
            format: string;
            sort: "updated:desc" | "name:asc" | "name:desc";
            ownership?: "all" | "complete" | "in-progress";
        };
        DeckLibraryItem: {
            id: string;
            name: string;
            format: string;
            assembled: boolean;
            createdAt: string;
            updatedAt: string;
            quantity: number;
            imageUri: string;
            colorIdentity: Array<string>;
            availability?: components["schemas"]["AvailabilityCounts"];
        };
        AvailabilityCounts: {
            required: number;
            exact: number;
            alternate: number;
            missing: number;
            free: number;
            inOtherDecks: number;
            conflict: number;
        };
        DeckWriteRequest: {
            name: string;
            description?: string;
            format?: string;
            assembled?: boolean;
        };
        Deck: {
            id: string;
            accountId: string;
            game: string;
            name: string;
            description: string;
            format: string;
            assembled: boolean;
            descriptionRevision: string;
            compositionRevision: string;
            createdAt: string;
            updatedAt: string;
            autoRefreshTokens: boolean;
        };
        DeckChoicePage: {
            items: Array<components["schemas"]["DeckChoice"]>;
            nextOffset: number | null;
            selected: components["schemas"]["DeckChoice"] | null;
        };
        DeckChoice: {
            id: string;
            name: string;
            format: string;
        };
        DeckDetail: components["schemas"]["DeckSnapshot"] & {
            warnings: Array<Record<string, unknown>>;
            deckDocuments: Record<string, components["schemas"]["CardDocument"]>;
        };
        DeckSnapshot: {
            decks: Array<components["schemas"]["Deck"]>;
            deckCards: Array<components["schemas"]["DeckCard"]>;
            deckTotals: Record<string, number>;
            deckCovers: Record<string, {
                imageUri: string;
            }>;
            availability: Record<string, components["schemas"]["AvailabilityCount"]>;
            ownedByCanonical: Record<string, number>;
            ownedPrintings: Array<components["schemas"]["OwnedPrinting"]>;
            valueEstimates: components["schemas"]["DeckValueEstimates"] | null;
            valuationError: components["schemas"]["ValueReadFailure"] | null;
            relatedTokens: components["schemas"]["DeckRelatedTokens"];
        };
        DeckCard: {
            id: string;
            deckId: string;
            accountId: string;
            game: string;
            catalogCardId: string;
            canonicalCardId: string;
            name: string;
            setCode: string;
            imageUri: string;
            backFaceImageUri?: string;
            backFaceName?: string;
            quantity: number;
            role: "main" | "sideboard" | "commander" | "companion";
            createdAt?: string;
            updatedAt?: string;
        };
        AvailabilityCount: {
            exact: number;
            alternate: number;
            missing: number;
            free: number;
            inOtherDecks: number;
            conflict: number;
            ownedCanonical: number;
            assembledRequired: number;
            sharedWith: Array<components["schemas"]["AssembledDeckShare"]>;
        };
        AssembledDeckShare: {
            deckId: string;
            deckName: string;
            quantity: number;
        };
        OwnedPrinting: {
            catalogCardId: string;
            canonicalCardId: string;
            quantity: number;
        };
        DeckValueEstimates: {
            evaluatedAt: string;
            required: components["schemas"]["ValueEstimate"];
            missing: components["schemas"]["ValueEstimate"];
        };
        ValueEstimate: {
            currency: "EUR";
            coveredValue: string;
            coveredQuantity: number;
            staleQuantity: number;
            unknownQuantity: number;
            totalQuantity: number;
            complete: boolean;
        };
        ValueReadFailure: {
            kind: "PriceReadUnavailable";
            message: string;
        };
        DeckRelatedTokens: {
            status: "available" | "partial" | "unavailable";
            items: Array<components["schemas"]["RelatedToken"]>;
            unresolved: Array<components["schemas"]["UnresolvedTokenReference"]>;
            unavailableEntryIds: Array<string>;
        };
        RelatedToken: {
            catalogCardId: string;
            name: string;
            layout: string;
            setCode: string;
            collectorNumber: string;
            canonicalCardId: string | null;
            faces: Array<components["schemas"]["RelatedTokenFace"]>;
            sourceEntryIds: Array<string>;
            suggestedQuantity: number;
            effectiveQuantity: number;
            userDelta: number;
            includeWhenOrphaned: boolean;
        };
        RelatedTokenFace: {
            name: string;
            typeLine: string;
            oracleText: string;
            colors: Array<string>;
            power: string | null;
            toughness: string | null;
            imageUri: string | null;
            imageUriSmall: string | null;
        };
        UnresolvedTokenReference: {
            catalogCardId: string;
            name: string;
            sourceEntryIds: Array<string>;
        };
        DeckPatchRequest: {
            name?: string;
            format?: string;
            description?: string;
            descriptionRevision?: string;
            assembled?: boolean;
            autoRefreshTokens?: boolean;
            tokenAction?: {
                op: "refresh";
            } | {
                op: "quantity";
                catalogCardId: string;
                quantity: number;
            } | {
                op: "include";
                catalogCardId: string;
                included: boolean;
            } | {
                op: "remove";
                catalogCardId: string;
            } | {
                op: "reset";
                catalogCardId: string;
            };
        };
        DescriptionConflict: {
            status: 409;
            kind: "DescriptionConflict";
            message: string;
            description: string;
            descriptionRevision: string;
        };
        OkResponse: {
            ok: true;
        };
        DeckCardAddRequest: {
            requestId: string;
            catalogCardId: string;
            canonicalCardId: string;
            name: string;
            setCode?: string;
            imageUri?: string;
            quantity?: number;
            role?: "main" | "sideboard" | "commander" | "companion";
        };
        DeckAcknowledgement: {
            requestId: string;
            deckId: string;
            revision: string;
            changes: Array<{
                entryId: string;
                catalogCardId: string;
                role: "main" | "sideboard" | "commander" | "companion";
                quantity: number;
                delta: number;
            }>;
            removedEntryIds: Array<string>;
        };
        DeckCardUpdateRequest: {
            requestId: string;
            quantity?: number;
            delta?: number;
            role?: "main" | "sideboard" | "commander" | "companion";
        };
    };
}
