// Generated from contracts/openapi.json by npm run generate:api.
export interface paths {
    "/api/v1/auth/login": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Exchange local credentials for an opaque session token */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["LoginRequest"];
                };
            };
            responses: {
                /** @description Authenticated session */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["AuthSession"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Invalid credentials */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Invalid request origin */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description JSON request body exceeds 1 MiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Authentication attempt limit reached */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/logout": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Revoke the supplied session token */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Session revoked or token already unknown */
                204: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content?: never;
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Invalid request origin */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/session": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Inspect selected session without exposing its token hash */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["SessionInfo"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/qr/requests": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Create a five-minute QR sign-in request for a browser or device
         * @description The QR contains only verificationUri/public code. Browser requester secrets use an HttpOnly cookie; device secrets are returned only to the initiating device. No-store.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["QrCreateRequest"];
                };
            };
            responses: {
                /** @description Created sign-in request */
                201: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["QrCreated"];
                    };
                };
                /** @description Invalid QR request fields */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A current approving session is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Invalid request origin or read-only shared Demo account (kind DEMO_ACCOUNT_READ_ONLY) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Unknown QR request */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Request decision conflicts or browser is already authenticated */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR JSON body exceeds 1 KiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR request limit reached; wait before retrying */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR authorization unavailable */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/qr/requests/{code}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                code: string;
            };
            cookie?: never;
        };
        /** Read safe QR request details before explicit approval */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    code: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Sign-in request details */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["QrRequestInfo"];
                    };
                };
                /** @description Invalid QR request fields */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A current approving session is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Invalid request origin */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Unknown QR request */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Request decision conflicts or browser is already authenticated */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR JSON body exceeds 1 KiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR request limit reached; wait before retrying */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR authorization unavailable */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/qr/requests/{code}/decision": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                code: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Approve or deny a QR request, bound to the exact current session */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    code: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["QrDecisionRequest"];
                };
            };
            responses: {
                /** @description Immutable decision */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["QrRequestInfo"];
                    };
                };
                /** @description Invalid decision fields, or a device approval without confirmed: true (kind ConfirmationRequired) */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A current approving session is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header, or the caller is a linked device session (kind DeviceSessionForbidden), or the shared Demo account is read-only (kind DEMO_ACCOUNT_READ_ONLY) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Unknown QR request */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Request decision conflicts or browser is already authenticated */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR JSON body exceeds 1 KiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR request limit reached; wait before retrying */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR authorization unavailable */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/qr/links/claim": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Claim a mobile link once for the scanning device
         * @description The first claim becomes the requester. It grants no session: the owner must approve it, after which the device redeems code and requesterSecret at /api/v1/auth/qr/token. No-store.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["QrLinkClaimRequest"];
                };
            };
            responses: {
                /** @description Claimed mobile link awaiting approval */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["QrLinkClaimed"];
                    };
                };
                /** @description Invalid QR request fields */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Invalid request origin or read-only shared Demo account (kind DEMO_ACCOUNT_READ_ONLY) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Unknown, expired or already claimed link */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR JSON body exceeds 1 KiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR request limit reached; wait before retrying */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR authorization unavailable */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/auth/qr/token": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Poll and redeem a QR request once using its private requester credential
         * @description Poll no faster than the returned interval. Browser success sets the ordinary session cookie without returning a token. Device success returns a bearer token. A consumed request cannot reissue a session; restart after a lost success response.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["QrTokenRequest"];
                };
            };
            responses: {
                /** @description Pending, terminal or authenticated result */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["QrTokenResult"];
                    };
                };
                /** @description Invalid QR request fields */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A current approving session is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Invalid request origin or read-only shared Demo account (kind DEMO_ACCOUNT_READ_ONLY) */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Unknown QR request */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Request decision conflicts or browser is already authenticated */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR JSON body exceeds 1 KiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR request limit reached; wait before retrying */
                429: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description QR authorization unavailable */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/catalog/search": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Search distinct MTG cards */
        get: {
            parameters: {
                query?: {
                    q?: string;
                    limit?: number;
                    offset?: number;
                    lang?: ("de" | "en" | "es" | "fr" | "it" | "pt" | "ja" | "ko" | "ru" | "zhs" | "zht" | "he" | "la" | "grc" | "ar" | "sa" | "ph" | "qya" | "dw" | "tlh")[];
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["SearchResponse"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        /**
         * Search distinct MTG cards with filters and optional facets
         * @description Filters apply to printings before deduplication by oracle ID. Results, counts, and facets use one published catalog generation. An unpublished catalog returns an empty result with generationId null.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            /** @description A JSON object, at most 1 MiB. Invalid field types return 400. */
            requestBody: {
                content: {
                    "application/json": components["schemas"]["CatalogSearchRequest"];
                };
            };
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["SearchResponse"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description JSON request body exceeds 1 MiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/catalog/printings/{printingId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                printingId: string;
            };
            cookie?: never;
        };
        /** Read a public Catalog Printing */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    printingId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CardDocument"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/catalog/cards/{oracleId}/printings": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                oracleId: string;
            };
            cookie?: never;
        };
        /** List printings of a canonical card */
        get: {
            parameters: {
                query?: {
                    limit?: number;
                    offset?: number;
                };
                header?: never;
                path: {
                    oracleId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["SearchResponse"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/inventory": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read a bounded Inventory window with complete snapshot metrics */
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
                    set?: string[];
                    page?: number;
                    revision?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Current consistent window */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["InventoryPage"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Inventory group not found */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Inventory changed; reset this query window */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["InventoryRevisionChanged"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        /** Add an idempotent inventory batch */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            /** @description A JSON object, at most 1 MiB. Invalid field types return 400. */
            requestBody: {
                content: {
                    "application/json": components["schemas"]["InventoryBatchRequest"];
                };
            };
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["InventoryAcknowledgement"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description requestId was already used with another payload, source, or context. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description JSON request body exceeds 1 MiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/inventory/{entryId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                entryId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove reviewed quantity with stable original receipt */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    entryId: string;
                };
                cookie?: never;
            };
            /** @description A JSON object, at most 1 MiB. Invalid field types return 400. */
            requestBody: {
                content: {
                    "application/json": components["schemas"]["InventoryRemoveRequest"];
                };
            };
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["InventoryAcknowledgement"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description requestId was already used with another payload, source, or context. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description JSON request body exceeds 1 MiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        /** Patch independent fields; signed delta floors at one, absolute nonpositive quantity removes */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    entryId: string;
                };
                cookie?: never;
            };
            /** @description A JSON object, at most 1 MiB. Invalid field types return 400. */
            requestBody: {
                content: {
                    "application/json": components["schemas"]["InventoryEntryUpdate"];
                };
            };
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["InventoryAcknowledgement"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description requestId conflict, or quantity reduced below Physical Box allocations. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"] | components["schemas"]["AllocationConflictResponse"];
                    };
                };
                /** @description JSON request body exceeds 1 MiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        trace?: never;
    };
    "/api/v1/mtg/inventory/groups": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read bounded account Groups */
        get: {
            parameters: {
                query?: {
                    offset?: number;
                    limit?: number;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            revision: string;
                            groups: components["schemas"]["InventoryGroupCount"][];
                            count: number;
                        };
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/physical-boxes": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * List account-owned Physical Boxes
         * @description Linked device sessions are forbidden.
         */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Physical Box registry result */
                200: {
                    headers: {
                        "Cache-Control"?: "private, no-store";
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["PhysicalBox"][];
                    };
                };
                /** @description Authentication required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Account owner required or invalid request origin */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/cardstation/devices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** List the account's linked Cardstations with live relay state */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Linked devices of type cardstation */
                200: {
                    headers: {
                        "Cache-Control"?: "private, no-store";
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CardstationDeviceList"];
                    };
                };
                /** @description Authentication required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/cardstation/devices/{deviceId}/state": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read one linked Cardstation with live relay state */
        get: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    deviceId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Cardstation summary */
                200: {
                    headers: {
                        "Cache-Control"?: "private, no-store";
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CardstationDeviceSummary"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Authentication required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Missing, foreign and non-Cardstation device IDs return the same 404 */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/cardstation/devices/{deviceId}/commands": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /**
         * Relay a command to an online Cardstation and await its decision
         * @description The API forwards the command over the device socket and waits up to 10 seconds. HTTP 200 carries the device decision, including rejected. The API never moves hardware or changes Inventory.
         */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    deviceId: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "application/json": components["schemas"]["CardstationCommandRequest"];
                };
            };
            responses: {
                /** @description Device decision */
                200: {
                    headers: {
                        "Cache-Control"?: "private, no-store";
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["CardstationCommandResult"];
                    };
                };
                /** @description kind ValidationFailed for an invalid command or Sort DSL */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Authentication required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Foreign origin or cross-site form submission */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Missing, foreign and non-Cardstation device IDs return the same 404 */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description kind DeviceOffline when no device socket is connected or it disconnects before answering; kind CommandTimeout when the device does not answer in time */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/deck-library": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /** Read revision-fenced bounded Deck metadata */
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
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DeckLibraryPage"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/decks": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create a deck and return the account deck list */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            /** @description A JSON object, at most 1 MiB. Invalid field types return 400. */
            requestBody: {
                content: {
                    "application/json": components["schemas"]["DeckWriteRequest"];
                };
            };
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Deck"][];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description JSON request body exceeds 1 MiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/decks/choices": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        /**
         * Read bounded owned MTG Deck choices
         * @description Only id, name and format. Literal case-insensitive name substring, ordered by ICU root name then UUID. Unknown or repeated query parameters return400. No implicit selected Deck; missing or foreign selectedDeckId returns selected:null.
         */
        get: {
            parameters: {
                query?: {
                    query?: string;
                    offset?: number;
                    limit?: number;
                    selectedDeckId?: string;
                };
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DeckChoicePage"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/decks/{deckId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                deckId: string;
            };
            cookie?: never;
        };
        /** Read an owned Deck Snapshot with optional legality */
        get: {
            parameters: {
                query?: {
                    /** @description Native boolean query; true independently loads only the selected Deck, false or omission preserves account directory metadata. The last occurrence wins; invalid boolean values return 400. */
                    selectedOnly?: boolean;
                    /** @description Literal false omits warnings and deckDocuments and requires a single selectedOnly parameter parsed as true. Missing or literal true preserves the full response. Invalid values, duplicate includeLegality occurrences and invalid narrow combinations return 400. */
                    includeLegality?: boolean;
                };
                header?: never;
                path: {
                    deckId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DeckDetail"] | components["schemas"]["DeckSnapshot"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        put?: never;
        post?: never;
        /** Delete a deck */
        delete: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    deckId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["OkResponse"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        /** Patch only supplied metadata fields */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    deckId: string;
                };
                cookie?: never;
            };
            /** @description A JSON object, at most 1 MiB. Invalid field types return 400. */
            requestBody: {
                content: {
                    "application/json": components["schemas"]["DeckPatchRequest"];
                };
            };
            responses: {
                /** @description Saved Deck */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["Deck"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Deck not found */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Stale Description revision; retain draft */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DescriptionConflict"];
                    };
                };
                /** @description JSON request body exceeds 1 MiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        trace?: never;
    };
    "/api/v1/mtg/decks/{deckId}/cards": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                deckId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Add a Catalog printing and return the original saved acknowledgement */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    deckId: string;
                };
                cookie?: never;
            };
            /** @description A JSON object, at most 1 MiB. Invalid field types return 400. */
            requestBody: {
                content: {
                    "application/json": components["schemas"]["DeckCardAddRequest"];
                };
            };
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DeckAcknowledgement"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description requestId was already used with another payload, source, or context. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description JSON request body exceeds 1 MiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/deck-cards/{entryId}": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                entryId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        /** Remove a Deck entry idempotently */
        delete: {
            parameters: {
                query: {
                    requestId: string;
                };
                header?: never;
                path: {
                    entryId: string;
                };
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Original acknowledgement */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DeckAcknowledgement"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description requestId was already used with another payload, source, or context. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        options?: never;
        head?: never;
        /** Apply quantity, atomic delta or role change; nonpositive quantity removes it */
        patch: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    entryId: string;
                };
                cookie?: never;
            };
            /** @description A JSON object, at most 1 MiB. Invalid field types return 400. */
            requestBody: {
                content: {
                    "application/json": components["schemas"]["DeckCardUpdateRequest"];
                };
            };
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["DeckAcknowledgement"];
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description requestId was already used with another payload, source, or context. */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description JSON request body exceeds 1 MiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use application/json */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        trace?: never;
    };
    "/api/v1/mtg/scan/sessions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Create a scan session */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path?: never;
                cookie?: never;
            };
            requestBody?: never;
            responses: {
                /** @description Successful response */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            session: components["schemas"]["ScanSession"];
                        };
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Scan temporarily unavailable; no partial write */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/v1/mtg/scan/sessions/{sessionId}/frames": {
        parameters: {
            query?: never;
            header?: never;
            path: {
                sessionId: string;
            };
            cookie?: never;
        };
        get?: never;
        put?: never;
        /** Upload and process a scan frame */
        post: {
            parameters: {
                query?: never;
                header?: never;
                path: {
                    sessionId: string;
                };
                cookie?: never;
            };
            requestBody: {
                content: {
                    "image/png": string;
                    "image/jpeg": string;
                    "image/webp": string;
                };
            };
            responses: {
                /** @description Processed scan frame */
                200: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": {
                            artifact: components["schemas"]["ScanArtifact"];
                            result: components["schemas"]["ScanResult"];
                        };
                    };
                };
                /** @description Invalid request */
                400: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description A valid session cookie or bearer token is required */
                401: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Cookie-authenticated mutations require a matching Origin header */
                403: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Scan session not found in this account */
                404: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Scan session is not open for uploads */
                409: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Image exceeds 10 MiB */
                413: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Use image/jpeg, image/png, or image/webp with matching image bytes */
                415: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Internal server error */
                500: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Scan processing failed. Retry the upload. */
                502: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
                /** @description Scan temporarily unavailable; no partial write */
                503: {
                    headers: {
                        [name: string]: unknown;
                    };
                    content: {
                        "application/json": components["schemas"]["ErrorResponse"];
                    };
                };
            };
        };
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        LoginRequest: {
            /** @description Case-insensitive username, normalized by trimming and lowercasing. */
            username: string;
            /** @description 12 to 128 characters for normal accounts. Only the shared `demo` account may send `demo`, and only when `DEMO_MODE=true` or `DEMO_LOGIN_ENABLED=true`. */
            password: string | "demo";
        };
        AuthSession: {
            user: {
                accountId: string;
                username: string;
                email: string;
                /** @enum {string} */
                avatarId: "wizard" | "knight" | "ranger" | "rogue" | "dragon" | "slime";
                /** @enum {string} */
                artworkId: "grove" | "tide" | "ember" | "astral";
            };
            /** @description Opaque bearer token. Store securely; the JSON API does not set a browser cookie. */
            token: string;
            /** Format: date-time */
            expiresAt: string;
        };
        ErrorResponse: {
            status: number;
            message: string;
            /** @description Reviewed domain failure kind when applicable. */
            kind?: string;
        };
        SessionInfo: {
            /**
             * @description The authenticated account is the shared read-only Demo account.
             * @constant
             */
            readOnlyDemo?: true;
            user: components["schemas"]["ProfileUser"];
            /** Format: date-time */
            expiresAt: string;
            /** @description Linked device identity for sessions issued by QR device requests; null for browser and password sessions. */
            device: components["schemas"]["SessionDevice"] | null;
        };
        ProfileUser: {
            accountId: string;
            username: string;
            email: string;
            /** @enum {unknown} */
            avatarId: "wizard" | "knight" | "ranger" | "rogue" | "dragon" | "slime";
            /** @enum {unknown} */
            artworkId: "grove" | "tide" | "ember" | "astral";
        };
        SessionDevice: {
            /** Format: uuid */
            id: string;
            name: string | null;
            type: components["schemas"]["DeviceType"] | null;
        };
        /** @enum {unknown} */
        DeviceType: "cardstation" | "scanner" | "other";
        /** @description Browser requests reject non-null deviceName and deviceType. */
        QrCreateRequest: {
            /** @enum {unknown} */
            kind: "browser" | "device";
            /** @description Device requests only. Self-reported and shown as such on approval. Trimmed, 1 to 64 UTF-16 units, without control, format or line/paragraph separator characters. */
            deviceName?: string | null;
            /** @description Device requests only. Defaults to other when deviceName is given. */
            deviceType?: components["schemas"]["DeviceType"] | null;
        };
        QrCreated: {
            code: string;
            /** @enum {unknown} */
            kind: "browser" | "device";
            /** Format: date-time */
            expiresAt: string;
            /** @constant */
            interval: 3;
            /** Format: uri */
            verificationUri: string;
            /** @description Returned only for device requests. Never place this secret in a QR, URL or log. */
            requesterSecret?: string;
        };
        QrRequestInfo: {
            code: string;
            /** @enum {unknown} */
            kind: "browser" | "device";
            /** @enum {unknown} */
            status: "pending" | "approved" | "denied" | "expired" | "consumed";
            /** Format: date-time */
            expiresAt: string;
            /** @description Present for device requests. Self-reported by the requesting device. */
            deviceName?: string | null;
            /** @description Present for device requests. */
            deviceType?: components["schemas"]["DeviceType"] | null;
            /**
             * Format: date-time
             * @description Request creation time.
             */
            createdAt: string;
            /** @description Present for mobile links only; null until a device claims the link. Shown on both screens. */
            comparisonCode?: string | null;
        };
        QrDecisionRequest: {
            /** @enum {unknown} */
            decision: "approve" | "deny";
            /** @description Must be true to approve a device request; otherwise 400 with kind ConfirmationRequired. Denials and browser approvals ignore it. */
            confirmed?: boolean;
        };
        QrLinkClaimRequest: {
            code: string;
            /** @description Self-reported and shown as such on approval. Trimmed, 1 to 64 UTF-16 units, without control, format or line/paragraph separator characters. */
            deviceName: string;
            /** @description Defaults to other. */
            deviceType?: components["schemas"]["DeviceType"] | null;
        };
        QrLinkClaimed: {
            /** @description Private to the claiming device. Never place this secret in a QR, URL or log. */
            requesterSecret: string;
            /** @description Shown on both screens so the owner can recognize the claiming device. */
            comparisonCode: string;
            /** Format: date-time */
            expiresAt: string;
            /** @constant */
            interval: 3;
        };
        QrTokenRequest: {
            code: string;
            requesterSecret?: string;
        };
        QrTokenResult: {
            /** @enum {unknown} */
            status: "pending" | "denied" | "expired" | "consumed";
        } | {
            /** @constant */
            status: "authenticated";
            /** Format: date-time */
            expiresAt: string;
            /** @description Device bearer token only; absent for browser redemption. */
            token?: string;
        };
        SearchResponse: {
            query: string;
            hits: components["schemas"]["CardDocument"][];
            estimatedTotalHits: number;
            processingTimeMs: number;
            generationId: string | null;
            facets?: components["schemas"]["CatalogFacets"];
            /** @description Exact matching Printing count in the same publication. estimatedTotalHits remains the canonical pagination total. */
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
            colors?: string[];
            color_identity?: string[];
            keywords?: string[];
            card_types?: string[];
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
            legalities?: {
                [key: string]: string;
            };
            back_face_name?: string;
            back_face_image_uri?: string;
        };
        CatalogFacets: {
            colors: {
                [key: string]: number;
            };
            rarity: {
                [key: string]: number;
            };
            set_code: {
                [key: string]: number;
            };
        };
        CatalogSearchRequest: {
            /** @default  */
            query: string;
            filters?: components["schemas"]["CatalogFilters"];
            /** @default 20 */
            limit: number;
            /** @default 0 */
            offset: number;
            /** @enum {unknown} */
            sort?: "name:asc" | "name:desc";
            /** @default false */
            facets: boolean;
        };
        /** @description Categories combine with AND. Rarities, types, legalities, and sets combine with OR within each category. Empty arrays apply no restriction. */
        CatalogFilters: {
            /** @description Match a nonempty subset of selected colors. C also accepts colorless cards; C alone accepts only colorless cards. */
            colors?: ("W" | "U" | "B" | "R" | "G" | "C")[];
            /** @description Match color identities that are subsets of the selected palette, including empty identities. C alone accepts only empty identities. C adds no restriction to a colored palette. */
            colorIdentity?: ("W" | "U" | "B" | "R" | "G" | "C")[];
            rarities?: ("common" | "uncommon" | "rare" | "mythic")[];
            types?: ("Creature" | "Instant" | "Sorcery" | "Enchantment" | "Artifact" | "Planeswalker" | "Land" | "Battle" | "Kindred")[];
            legalities?: ("standard" | "pioneer" | "modern" | "legacy" | "vintage" | "commander" | "pauper" | "brawl")[];
            /** @description Set codes are normalized to lowercase. */
            sets?: string[];
            colorMatch?: components["schemas"]["ColorMatch"];
            /** @description Matching Printing languages before canonical grouping. Omitted or empty means unrestricted. */
            languages?: ("de" | "en" | "es" | "fr" | "it" | "pt" | "ja" | "ko" | "ru" | "zhs" | "zht" | "he" | "la" | "grc" | "ar" | "sa" | "ph" | "qya" | "dw" | "tlh")[];
        };
        /** @description (OR any selected color) AND every required color, excluding every not color. Empty any adds no restriction; omitted not is empty. Arrays must be pairwise disjoint. Additional card colors are permitted unless excluded; C means an empty color set. */
        ColorMatch: {
            /** @enum {unknown} */
            field: "color" | "identity";
            any: ("W" | "U" | "B" | "R" | "G" | "C")[];
            all: ("W" | "U" | "B" | "R" | "G" | "C")[];
            not?: ("W" | "U" | "B" | "R" | "G" | "C")[];
        };
        InventoryPage: {
            /** @constant */
            kind: "Page";
            query: components["schemas"]["InventoryWindowQuery"];
            queryKey: string;
            revision: string;
            entries: components["schemas"]["InventoryWindowEntry"][];
            memberships: {
                /** Format: uuid */
                entryId: string;
                /** Format: uuid */
                groupId: string;
            }[];
            groups: components["schemas"]["InventoryGroupCount"][];
            groupPage: components["schemas"]["InventoryGroupCount"][];
            groupCount: number;
            matching: components["schemas"]["InventoryCounts"];
            totals: components["schemas"]["InventoryTotals"];
            sets: {
                code: string;
                name: string;
            }[];
            setProgress: {
                setCode: string;
                ownedCanonicalCount: number;
                catalogCanonicalCount: number;
            } | null;
            /** Format: date-time */
            viewedAt: string;
        };
        InventoryWindowQuery: {
            /** @default  */
            q: string;
            sets: string[];
            /**
             * @default all
             * @enum {unknown}
             */
            finish: "all" | "foil" | "nonfoil";
            /**
             * @default all
             * @enum {unknown}
             */
            condition: "all" | "NM" | "LP" | "MP" | "HP" | "DMG";
            /**
             * @default name
             * @enum {unknown}
             */
            sort: "name" | "set" | "newest";
            /**
             * @default asc
             * @enum {unknown}
             */
            dir: "asc" | "desc";
            /**
             * @default null
             * @enum {unknown}
             */
            variant: "finish" | "condition" | "quantity" | null;
            /**
             * @default asc
             * @enum {unknown}
             */
            variantDir: "asc" | "desc";
            /**
             * @default cards
             * @enum {unknown}
             */
            view: "cards" | "groups";
            group: string | null;
            offset: number;
            /** @default 50 */
            limit: number;
        };
        InventoryWindowEntry: {
            /** Format: uuid */
            id: string;
            accountId: string;
            /** Format: uuid */
            inventoryId: string;
            game: string;
            catalogCardId: string;
            canonicalCardId: string;
            name: string;
            setCode: string;
            imageUri: string;
            quantity: number;
            /** @enum {unknown} */
            finish: "nonfoil" | "foil";
            /** @enum {unknown} */
            condition: "NM" | "LP" | "MP" | "HP" | "DMG";
            notes: string;
            notesRevision: string;
            spellbookPosition: number;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        InventoryGroupCount: {
            /** Format: uuid */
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
            /** @constant */
            kind: "RevisionChanged";
            revision: string;
        };
        InventoryBatchRequest: {
            requestId: string;
            /**
             * @default mobile
             * @enum {unknown}
             */
            source: "mobile" | "web" | "import" | "scan" | "scan_review";
            items: components["schemas"]["InventoryBatchItem"][];
        };
        InventoryBatchItem: {
            /** Format: uuid */
            catalogCardId: string;
            /** @enum {unknown} */
            finish?: "nonfoil" | "foil";
            /** @enum {unknown} */
            condition?: "NM" | "LP" | "MP" | "HP" | "DMG";
            quantity: number;
            notes?: string;
            notesRevision?: string;
        };
        InventoryAcknowledgement: {
            requestId: string;
            inventoryId: string | null;
            revision: string;
            changes: {
                entryId: string;
                catalogCardId: string;
                /** @enum {unknown} */
                finish: "nonfoil" | "foil";
                /** @enum {unknown} */
                condition: "NM" | "LP" | "MP" | "HP" | "DMG";
                quantity: number;
                delta: number;
                notesRevision: string;
            }[];
            removedEntryIds: string[];
            groups: {
                groupId: string;
                name?: string;
            }[];
            removedGroupIds: string[];
            memberships: {
                entryId: string;
                groupIds: string[];
            }[];
            import?: {
                resolvedCount: number;
                unresolvedCount: number;
                ambiguousCount: number;
            };
        };
        /** @description Supply quantity or delta, not both. Omitted fields remain unchanged. Notes requires notesRevision. Zero delta is invalid. At least one field is required. */
        InventoryEntryUpdate: {
            requestId: string;
            quantity?: number;
            delta?: number;
            notes?: string;
            notesRevision?: string;
        };
        /** @description 409 AllocationConflict. The request would leave fewer copies than are allocated at the constraining location. */
        AllocationConflictResponse: {
            /** @constant */
            status: 409;
            /** @constant */
            kind: "AllocationConflict";
            message: string;
            /** @description Copies allocated at the source Box, or across all Boxes for an Inventory quantity reduction. */
            allocatedQuantity: number;
            /** @description Copies the relocation requested, or the reduced owned quantity. */
            requestedQuantity: number;
        };
        InventoryRemoveRequest: {
            requestId: string;
            expectedQuantity: number;
        };
        PhysicalBox: {
            /** Format: uuid */
            id: string;
            name: string;
            condition: components["schemas"]["PhysicalBoxCondition"] | null;
        };
        /** @description Sort Rule v1 predicates. Each field occurs at most once. */
        PhysicalBoxCondition: ({
            /** @constant */
            field: "printedColor";
            oneOf: ("white" | "blue" | "black" | "red" | "green" | "multicolor" | "colorless")[];
        } | {
            /** @constant */
            field: "rarity";
            oneOf: ("common" | "uncommon" | "rare" | "mythic" | "special" | "bonus")[];
        } | {
            /** @constant */
            field: "setCode";
            oneOf: string[];
        })[];
        CardstationDeviceList: {
            devices: components["schemas"]["CardstationDeviceSummary"][];
        };
        CardstationDeviceSummary: {
            /** Format: uuid */
            deviceId: string;
            name: string | null;
            /** @enum {unknown} */
            connectionState: "online" | "offline";
            /** Format: date-time */
            connectedAt: string | null;
            /** Format: date-time */
            lastSeenAt: string;
            /** @description Last snapshot received by this API process; retained while offline and lost on restart. */
            snapshot: components["schemas"]["CardstationDeviceSnapshot"] | null;
        };
        /** @description Latest state reported by the device. The API stores it in memory only and never derives Inventory or Physical Box changes from it. */
        CardstationDeviceSnapshot: {
            revision: number;
            /** @description Device phase such as idle, sorting, paused, homing or error. */
            phase: string;
            positionKnown: boolean;
            simulation: boolean;
            controlsEnabled: boolean;
            /** @description Slot numbers are unique. */
            slots: components["schemas"]["CardstationSlotSnapshot"][];
            activeRule: components["schemas"]["CardstationSortRuleV1"] | null;
            job: components["schemas"]["CardstationJobSnapshot"] | null;
            /** Format: date-time */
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
            /** Format: date-time */
            observedAt: string | null;
        };
        /** @description Mirrors contracts/schemas/cardstation-sort-rule.v1.schema.json. The first matching rule wins; unreliable recognition uses fallbackSlot. Each field appears at most once per rule. */
        CardstationSortRuleV1: {
            /** @constant */
            dsl: "spellbook.cardstation.sort";
            /** @constant */
            version: 1;
            name: string;
            rules: {
                when: ({
                    /** @constant */
                    field: "printedColor";
                    oneOf: ("white" | "blue" | "black" | "red" | "green" | "multicolor" | "colorless")[];
                } | {
                    /** @constant */
                    field: "rarity";
                    oneOf: ("common" | "uncommon" | "rare" | "mythic" | "special" | "bonus")[];
                } | {
                    /** @constant */
                    field: "setCode";
                    oneOf: string[];
                })[];
                slot: number;
            }[];
            fallbackSlot: number;
        };
        CardstationJobSnapshot: {
            jobId: string | null;
            /** @enum {unknown} */
            status: "idle" | "running" | "paused" | "stopping" | "error";
            ruleName: string | null;
            processedCount: number;
            error: string | null;
        };
        /** @description rule is required for set_sort_rule and forbidden for other types. */
        CardstationCommandRequest: {
            /** @enum {unknown} */
            type: "set_sort_rule";
            rule: components["schemas"]["CardstationSortRuleV1"];
        } | {
            /** @enum {unknown} */
            type: "start" | "pause" | "stop";
        };
        CardstationCommandResult: {
            /** Format: uuid */
            commandId: string;
            /** Format: uuid */
            deviceId: string;
            /** @enum {unknown} */
            type: "set_sort_rule" | "start" | "pause" | "stop";
            /**
             * @description Decision reported by the device.
             * @enum {unknown}
             */
            status: "accepted" | "rejected";
            reason: string | null;
            revision: number | null;
            /** Format: date-time */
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
            items: components["schemas"]["DeckLibraryItem"][];
        };
        DeckLibraryQuery: {
            query: string;
            format: string;
            /** @enum {unknown} */
            sort: "updated:desc" | "name:asc" | "name:desc";
            /** @enum {string} */
            ownership?: "all" | "complete" | "in-progress";
        };
        DeckLibraryItem: {
            /** Format: uuid */
            id: string;
            name: string;
            format: string;
            assembled: boolean;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            quantity: number;
            imageUri: string;
            colorIdentity: string[];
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
            /** @default  */
            description: string;
            /** @default Commander */
            format: string;
            /** @default false */
            assembled: boolean;
        };
        Deck: {
            /** Format: uuid */
            id: string;
            accountId: string;
            game: string;
            name: string;
            description: string;
            format: string;
            assembled: boolean;
            descriptionRevision: string;
            compositionRevision: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
            /** @default true */
            autoRefreshTokens: boolean;
        };
        DeckChoicePage: {
            items: components["schemas"]["DeckChoice"][];
            nextOffset: number | null;
            selected: components["schemas"]["DeckChoice"] | null;
        };
        DeckChoice: {
            /** Format: uuid */
            id: string;
            name: string;
            format: string;
        };
        DeckDetail: components["schemas"]["DeckSnapshot"] & {
            warnings: Record<string, never>[];
            deckDocuments: {
                [key: string]: components["schemas"]["CardDocument"];
            };
        };
        DeckSnapshot: {
            decks: components["schemas"]["Deck"][];
            deckCards: components["schemas"]["DeckCard"][];
            deckTotals: {
                [key: string]: number;
            };
            deckCovers: {
                [key: string]: {
                    imageUri: string;
                };
            };
            availability: {
                [key: string]: components["schemas"]["AvailabilityCount"];
            };
            ownedByCanonical: {
                [key: string]: number;
            };
            ownedPrintings: components["schemas"]["OwnedPrinting"][];
            valueEstimates: components["schemas"]["DeckValueEstimates"] | null;
            valuationError: components["schemas"]["ValueReadFailure"] | null;
            relatedTokens: components["schemas"]["DeckRelatedTokens"];
        };
        DeckCard: {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            deckId: string;
            accountId: string;
            game: string;
            catalogCardId: string;
            canonicalCardId: string;
            name: string;
            setCode: string;
            imageUri: string;
            /** @description Back-face image for this Printing when present in the active Catalog. */
            backFaceImageUri?: string;
            backFaceName?: string;
            quantity: number;
            /** @enum {unknown} */
            role: "main" | "sideboard" | "commander" | "companion";
            /** Format: date-time */
            createdAt?: string;
            /** Format: date-time */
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
            sharedWith: components["schemas"]["AssembledDeckShare"][];
        };
        AssembledDeckShare: {
            /** Format: uuid */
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
            /** Format: date-time */
            evaluatedAt: string;
            required: components["schemas"]["ValueEstimate"];
            missing: components["schemas"]["ValueEstimate"];
        };
        ValueEstimate: {
            /** @constant */
            currency: "EUR";
            coveredValue: string;
            coveredQuantity: number;
            staleQuantity: number;
            unknownQuantity: number;
            totalQuantity: number;
            complete: boolean;
        };
        ValueReadFailure: {
            /** @constant */
            kind: "PriceReadUnavailable";
            message: string;
        };
        DeckRelatedTokens: {
            /** @enum {string} */
            status: "available" | "partial" | "unavailable";
            items: components["schemas"]["RelatedToken"][];
            unresolved: components["schemas"]["UnresolvedTokenReference"][];
            unavailableEntryIds: string[];
        };
        RelatedToken: {
            catalogCardId: string;
            name: string;
            layout: string;
            setCode: string;
            collectorNumber: string;
            canonicalCardId: string | null;
            faces: components["schemas"]["RelatedTokenFace"][];
            sourceEntryIds: string[];
            suggestedQuantity: number;
            effectiveQuantity: number;
            userDelta: number;
            includeWhenOrphaned: boolean;
        };
        RelatedTokenFace: {
            name: string;
            typeLine: string;
            oracleText: string;
            colors: string[];
            power: string | null;
            toughness: string | null;
            imageUri: string | null;
            imageUriSmall: string | null;
        };
        UnresolvedTokenReference: {
            catalogCardId: string;
            name: string;
            sourceEntryIds: string[];
        };
        DeckPatchRequest: {
            name?: string;
            format?: string;
            description?: string;
            descriptionRevision?: string;
            assembled?: boolean;
            autoRefreshTokens?: boolean;
            tokenAction?: {
                /** @constant */
                op: "refresh";
            } | {
                /** @constant */
                op: "quantity";
                catalogCardId: string;
                quantity: number;
            } | {
                /** @constant */
                op: "include";
                catalogCardId: string;
                included: boolean;
            } | {
                /** @constant */
                op: "remove";
                catalogCardId: string;
            } | {
                /** @constant */
                op: "reset";
                catalogCardId: string;
            };
        };
        DescriptionConflict: {
            /** @constant */
            status: 409;
            /** @constant */
            kind: "DescriptionConflict";
            message: string;
            description: string;
            descriptionRevision: string;
        };
        OkResponse: {
            /** @constant */
            ok: true;
        };
        DeckCardAddRequest: {
            requestId: string;
            catalogCardId: string;
            canonicalCardId: string;
            name: string;
            setCode?: string;
            imageUri?: string;
            /** @default 1 */
            quantity: number;
            /**
             * @default main
             * @enum {unknown}
             */
            role: "main" | "sideboard" | "commander" | "companion";
        };
        DeckAcknowledgement: {
            requestId: string;
            deckId: string;
            revision: string;
            changes: {
                entryId: string;
                catalogCardId: string;
                /** @enum {unknown} */
                role: "main" | "sideboard" | "commander" | "companion";
                quantity: number;
                delta: number;
            }[];
            removedEntryIds: string[];
        };
        DeckCardUpdateRequest: {
            requestId: string;
            quantity?: number;
            /** @description Nonzero signed quantity delta. Ordinary decreases stop at one copy; use DELETE to remove the entry. */
            delta?: number;
            /** @enum {unknown} */
            role?: "main" | "sideboard" | "commander" | "companion";
        };
        ScanSession: {
            /** Format: uuid */
            id: string;
            /** @constant */
            game: "mtg";
            /** @enum {unknown} */
            status: "open" | "pending_review" | "committed" | "cancelled";
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        ScanArtifact: components["schemas"]["ScanResult"] & {
            /** Format: uuid */
            id: string;
            /** Format: uuid */
            sessionId: string;
            /** Format: date-time */
            createdAt: string;
            /** Format: date-time */
            updatedAt: string;
        };
        ScanResult: {
            /** Format: uuid */
            artifactId: string;
            /** @enum {unknown} */
            status: "matched" | "ambiguous" | "no_match" | "failed";
            qualityScore: number;
            embeddingModelVersion: string;
            ocrModelVersion: string;
            ocrTokens: {
                name?: string;
                setCode?: string;
                collectorNumber?: string;
            };
            candidates: components["schemas"]["ScanCandidate"][];
        };
        ScanCandidate: {
            /** Format: uuid */
            catalogCardId: string;
            /** Format: uuid */
            canonicalCardId: string;
            /** Format: uuid */
            oracleId: string;
            name: string;
            setCode: string;
            collectorNumber: string;
            imageUri: string;
            similarityScore: number;
            ocrScore: number;
            finalScore: number;
            matchReason: string;
        } & {
            confidence?: number;
        };
    };
    responses: {
        /** @description Structured error response */
        BadRequest: {
            headers: {
                [name: string]: unknown;
            };
            content: {
                "application/json": components["schemas"]["ErrorResponse"];
            };
        };
    };
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export type operations = Record<string, never>;
