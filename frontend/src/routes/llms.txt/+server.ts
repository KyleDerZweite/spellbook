import type { RequestHandler } from './$types';
import { demoMode } from '#lib/server/auth/demo.ts';
import { registrationOpen } from '#lib/server/auth/registration.ts';

export const GET: RequestHandler = ({ url }) => {
	const origin = url.origin;
	const overview = `# Spellbook

> Spellbook manages Magic: The Gathering inventories and decklists, with public catalog search and authenticated card-image upload and review.

Catalog browsing is public. Inventory, decks, scan sessions, and account settings belong to the signed-in account. Scan candidates enter inventory only after explicit review and confirmation. The application and API origin is ${origin}.
`;
	const accountGuide = demoMode
		? `
This deployment is in demo mode. New account registration is disabled. Do not call the registration API or claim that you created an account here.

If the user explicitly asks to explore this shared demo, open the demo login page and follow the credentials displayed there. The shared Demo account is read-only through the API. Interactive changes in the web app stay in the browser.

For personal registration, ask the user for their intended non-demo Spellbook deployment.

## Demo access

- [Demo login](${origin}/auth/login): Sign in only when the user requests exploration of the shared demo.
`
		: !registrationOpen()
			? `
Self-service registration is disabled on this deployment. Do not call the registration API or claim that you created an account here. Ask the user to request an account from the operator, then sign in with the credentials they provide.

## Account entry points

- [Login API](${origin}/api/v1/auth/login): POST JSON credentials to receive a session with HTTP 200.
- [Logout API](${origin}/api/v1/auth/logout): POST with the stored Authorization: Bearer header to revoke the current token.
- [Sign in](${origin}/auth/login): Browser login for an existing account.
`
			: `
Use this guide only when the user asks you to create your own new account on this Spellbook deployment. This is ordinary local account registration, not an OAuth delegation or the auth.md protocol.

Keep registration and login requests on this origin. Do not forward credentials or authorization headers to another origin, including redirects.

Ask the user which username to use unless their chosen username is already known. Usernames contain 3 to 32 ASCII letters, digits, underscores, or hyphens and start with a letter or digit. The server trims and lowercases them. Do not invent an email address or ask for one. Registration has no email field.

Generate a password with a cryptographically secure random generator. Use at least 24 characters; the API accepts 12 to 128 characters. Do not reuse a password or choose a memorable example password.

Choose an available agent or user protected credential store before registration. If none is available, ask the user where to store the credentials before creating the account. Store the origin, selected username, and generated password there before submitting registration so a lost response can be recovered. Never print passwords or tokens in chat, tool output, or logs. Never save plaintext secrets in repository files. Use a request mechanism that keeps secret request bodies, responses, and authorization headers out of logs and shell arguments.

Send POST ${origin}/api/v1/auth/register with Content-Type: application/json. The JSON body contains exactly username and password, using the selected username and generated password from the protected store. Native clients may omit Origin. If you send Origin, it must equal ${origin}.

HTTP 201 confirms account creation. The JSON response contains user, token, and expiresAt. The user object includes accountId and the normalized username. Save the returned username, accountId, token, and expiresAt in the protected store before reporting success. If storage fails after creation, report the storage failure without exposing secrets or creating a replacement account.

The token is a full-account bearer session with a fixed 30-day lifetime. It has no delegated scopes or refresh token. Protect it like the password. Report only the account username and that credentials were saved, never their values.

- HTTP 400 is a generic registration failure, including invalid credentials or an unavailable username. Check the documented credential rules. Ask the user for another username if the chosen name is unavailable; do not automatically rename the account.
- HTTP 429 means the authentication limit was reached. Respect Retry-After if present. Otherwise wait for the documented 15-minute attempt window before retrying.
- A network failure or unexpected response can leave account creation uncertain. Try POST ${origin}/api/v1/auth/login with the same stored username and password before submitting registration again. HTTP 200 verifies access to the account and returns user, token, and expiresAt. Store these securely. If login does not verify the account, report the unresolved outcome before attempting another registration. Do not create a second account under a different name.

Use Authorization: Bearer with the stored token for the supported /api/v1/mtg/ operations. [OpenAPI](${origin}/openapi.json) describes the versioned operations and request schemas. An invalid explicit bearer token fails instead of falling back to a browser cookie. A foreign Origin is rejected by guarded operations; follow the operation's origin and content-type requirements.

When the token expires, sign in through POST ${origin}/api/v1/auth/login with the stored credentials and protect the replacement token. To revoke the current token, send POST ${origin}/api/v1/auth/logout with its Authorization: Bearer header. HTTP 204 confirms logout. Logout revokes this token, not the account or its other sessions.

Browser access uses its own login cookie; JSON registration does not set that cookie.

## Account entry points

- [Registration API](${origin}/api/v1/auth/register): POST JSON credentials to create an account and receive HTTP 201.
- [Login API](${origin}/api/v1/auth/login): POST JSON credentials to receive a session with HTTP 200.
- [Logout API](${origin}/api/v1/auth/logout): POST with the stored Authorization: Bearer header to revoke the current token.
- [Create account](${origin}/auth/register): Browser registration, which starts in Inventory.
- [Sign in](${origin}/auth/login): Browser login for an existing account.
`;
	const mcpGuide = `
## Remote MCP

Spellbook serves a read-only Streamable HTTP MCP endpoint at [MCP endpoint](${origin}/mcp). Remote clients authorize with OAuth 2.1, mandatory PKCE S256, and HTTPS Client ID Metadata Documents. Dynamic client registration is not supported. Never put access tokens in query strings; send Authorization: Bearer with HEADER transport.

- [Protected resource metadata](${origin}/.well-known/oauth-protected-resource): Resource ${origin}/mcp, authorization server, and read-only scopes.
- [Authorization server metadata](${origin}/.well-known/oauth-authorization-server): Authorization, token, and revocation endpoints.
- Read-only scopes: catalog:read (card search and lookup), inventory:read (authenticated inventory summary and list/filter), decks:read (authenticated deck list and detail).
- Connected applications appear in Settings, where the account owner can revoke access immediately.
`;
	return new Response(
		`${overview}${accountGuide}${mcpGuide}
## Application and API

- [Catalog search](${origin}/mtg/search): Browse canonical cards and their printings without an account.
- [Inventory](${origin}/mtg/inventory): Manage the signed-in account's owned physical cards.
- [Decks](${origin}/mtg/decks): Manage decklists and compare requirements with owned cards.
- [Scan review](${origin}/mtg/scan): Upload card images, review candidates, and explicitly confirm inventory additions.
- [OpenAPI](${origin}/openapi.json): Methods, request schemas, and responses for /api/v1/mtg/ operations.
`,
		{
			headers: {
				'Content-Type': 'text/plain; charset=utf-8',
				'Cache-Control': 'no-store'
			}
		}
	);
};
