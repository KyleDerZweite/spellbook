-- Mobile links: an owner session creates a device request that one device then claims.
ALTER TABLE "qr_authorizations" ADD COLUMN "owner_session_hash" text;
--> statement-breakpoint
ALTER TABLE "qr_authorizations" ALTER COLUMN "secret_hash" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "qr_authorizations" ADD CONSTRAINT "qr_authorizations_link_check" CHECK ("qr_authorizations"."owner_session_hash" is null or "qr_authorizations"."kind" = 'device');
--> statement-breakpoint
-- Only a mobile link may lack a requester, and it cannot be approved until a device claims it.
ALTER TABLE "qr_authorizations" ADD CONSTRAINT "qr_authorizations_requester_check" CHECK ("qr_authorizations"."secret_hash" is not null or ("qr_authorizations"."owner_session_hash" is not null and "qr_authorizations"."status" in ('pending', 'denied')));
