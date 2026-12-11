import type { AuthSession, AuthUser } from './auth.ts';
import type { DeviceType } from './devices.ts';

export function validQrCredential(value: unknown): value is string {
	return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
}

export type QrKind = 'browser' | 'device';
export type QrStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'consumed';
export interface QrRequestInfo {
	code: string;
	kind: QrKind;
	status: QrStatus;
	expiresAt: string;
	createdAt: string;
	/** Present for device requests only; self-reported by the requesting device. */
	deviceName?: string | null;
	deviceType?: DeviceType | null;
	/** Present for mobile links only; null until a device claims the link. */
	comparisonCode?: string | null;
}
/** A device request created by a signed-in owner for a phone to claim. */
export interface QrLinkCreated {
	code: string;
	expiresAt: string;
	interval: 3;
	qrUrl: string;
}
export interface QrLinkClaimRequest {
	code: string;
	deviceName: string;
	deviceType?: DeviceType;
}
export interface QrLinkClaimed {
	/** Redeems the link at the QR token endpoint once the owner approves. */
	requesterSecret: string;
	/** Shown on both screens so the owner can recognize the claiming device. */
	comparisonCode: string;
	expiresAt: string;
	interval: 3;
}
export interface QrCreated {
	code: string;
	kind: QrKind;
	expiresAt: string;
	interval: 3;
	requesterSecret: string;
}
export interface QrCreateRequest {
	kind: QrKind;
	/** Device requests only: trimmed 1 to 64 characters without control characters. */
	deviceName?: string;
	/** Device requests only; defaults to 'other' when deviceName is given. */
	deviceType?: DeviceType;
}
export interface QrCreateResponse {
	code: string;
	kind: QrKind;
	expiresAt: string;
	interval: 3;
	verificationUri: string;
	requesterSecret?: string;
}
export interface QrDecisionRequest {
	decision: 'approve' | 'deny';
	/** Required as true to approve a device request (in-person comparison); else 400 ConfirmationRequired. */
	confirmed?: boolean;
}
export interface QrTokenRequest {
	code: string;
	requesterSecret?: string;
}
export type QrTokenResponse =
	| { status: 'pending' | 'denied' | 'expired' | 'consumed' }
	| { status: 'authenticated'; expiresAt: string; token?: string };
export type QrRedemption =
	| { kind: QrKind; status: 'pending' | 'denied' | 'expired' | 'consumed' }
	| { kind: QrKind; status: 'authenticated'; session: AuthSession };

// These credentials are supplied by the server adapter, never deserialized wholesale.
// The stored kind determines which credential may redeem a request.
export interface QrRequester {
	requesterSecret?: string;
	browserSecret?: string;
	browserAuthenticated?: boolean;
}
export interface QrAuthApplication {
	create(kind: QrKind, address: string): Promise<QrCreated>;
	inspect(actor: AuthUser, code: string, address: string): Promise<QrRequestInfo>;
	decide(
		actor: AuthUser,
		code: string,
		decision: 'approve' | 'deny',
		address: string,
		confirmed?: boolean
	): Promise<QrRequestInfo>;
	redeem(code: string, requester: QrRequester, address: string): Promise<QrRedemption>;
}
