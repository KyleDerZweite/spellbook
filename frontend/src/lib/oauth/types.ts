export interface ConnectedAgentGrant {
	id: string;
	clientId: string;
	clientName: string;
	scopes: string[];
	resource: string;
	createdAt: string;
	lastUsedAt: string | null;
}

export interface ConnectedAgentGrantList {
	grants: ConnectedAgentGrant[];
}

export interface OAuthConsentClient {
	clientId: string;
	name: string;
	redirectUri: string;
	redirectHost: string;
}

export interface OAuthConsentPreview {
	kind: 'Consent';
	client: OAuthConsentClient;
	scopes: string[];
	resource: string;
	review: string;
}

export interface OAuthAuthorizationRedirect {
	kind: 'Redirect';
	redirectTo: string;
}

export type OAuthAuthorizationPreview = OAuthConsentPreview | OAuthAuthorizationRedirect;

export interface OAuthAuthorizationDecision {
	decision: 'approve' | 'deny';
	review: string;
	client_id?: string;
	redirect_uri?: string;
	response_type?: string;
	scope?: string;
	state?: string;
	code_challenge?: string;
	code_challenge_method?: string;
	resource?: string;
}
