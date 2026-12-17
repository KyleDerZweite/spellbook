-- Declarative Spellbook schema: 10_auth.sql

CREATE TABLE public.auth_identities (
    id uuid NOT NULL,
    account_id text NOT NULL,
    provider_type text NOT NULL,
    issuer text NOT NULL,
    subject text NOT NULL,
    email_at_login text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.auth_sessions (
    token_hash text NOT NULL,
    account_id text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    device_id uuid,
    device_name text,
    device_type text,
    last_seen_at timestamp with time zone,
    CONSTRAINT auth_sessions_device_check CHECK ((((device_id IS NULL) AND (device_name IS NULL) AND (device_type IS NULL) AND (last_seen_at IS NULL)) OR ((device_id IS NOT NULL) AND (last_seen_at IS NOT NULL)))),
    CONSTRAINT auth_sessions_device_type_check CHECK ((device_type = ANY (ARRAY['cardstation'::text, 'scanner'::text, 'other'::text])))
);

CREATE TABLE public.local_credentials (
    account_id text NOT NULL,
    username text NOT NULL,
    password_hash text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.qr_authorizations (
    code_hash text NOT NULL,
    secret_hash text,
    kind text NOT NULL,
    status text DEFAULT 'pending'::text NOT NULL,
    approver_account_id text,
    approver_session_hash text,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    device_name text,
    device_type text,
    owner_session_hash text,
    CONSTRAINT qr_authorizations_approver_check CHECK ((((status = 'pending'::text) AND (approver_account_id IS NULL) AND (approver_session_hash IS NULL)) OR ((status <> 'pending'::text) AND (approver_account_id IS NOT NULL) AND (approver_session_hash IS NOT NULL)))),
    CONSTRAINT qr_authorizations_device_metadata_check CHECK (((kind = 'device'::text) OR ((device_name IS NULL) AND (device_type IS NULL)))),
    CONSTRAINT qr_authorizations_device_type_check CHECK ((device_type = ANY (ARRAY['cardstation'::text, 'scanner'::text, 'other'::text]))),
    CONSTRAINT qr_authorizations_kind_check CHECK ((kind = ANY (ARRAY['browser'::text, 'device'::text]))),
    CONSTRAINT qr_authorizations_link_check CHECK (((owner_session_hash IS NULL) OR (kind = 'device'::text))),
    CONSTRAINT qr_authorizations_requester_check CHECK (((secret_hash IS NOT NULL) OR ((owner_session_hash IS NOT NULL) AND (status = ANY (ARRAY['pending'::text, 'denied'::text]))))),
    CONSTRAINT qr_authorizations_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'denied'::text, 'consumed'::text])))
);

CREATE TABLE public.user_profiles (
    account_id text NOT NULL,
    username text NOT NULL,
    email text DEFAULT ''::text NOT NULL,
    last_seen_at timestamp with time zone DEFAULT now() NOT NULL,
    avatar_id text DEFAULT 'wizard'::text NOT NULL,
    artwork_id text DEFAULT 'grove'::text NOT NULL,
    profile_card jsonb
);

ALTER TABLE ONLY public.auth_identities
    ADD CONSTRAINT auth_identities_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.auth_sessions
    ADD CONSTRAINT auth_sessions_pkey PRIMARY KEY (token_hash);

ALTER TABLE ONLY public.local_credentials
    ADD CONSTRAINT local_credentials_pkey PRIMARY KEY (account_id);

ALTER TABLE ONLY public.local_credentials
    ADD CONSTRAINT local_credentials_username_unique UNIQUE (username);

ALTER TABLE ONLY public.qr_authorizations
    ADD CONSTRAINT qr_authorizations_pkey PRIMARY KEY (code_hash);

ALTER TABLE ONLY public.user_profiles
    ADD CONSTRAINT user_profiles_pkey PRIMARY KEY (account_id);

CREATE INDEX auth_identities_account_idx ON public.auth_identities USING btree (account_id);

CREATE UNIQUE INDEX auth_identities_provider_subject_idx ON public.auth_identities USING btree (provider_type, issuer, subject);

CREATE INDEX auth_sessions_account_idx ON public.auth_sessions USING btree (account_id);

CREATE UNIQUE INDEX auth_sessions_device_idx ON public.auth_sessions USING btree (device_id) WHERE (device_id IS NOT NULL);

CREATE INDEX qr_authorizations_expiry_idx ON public.qr_authorizations USING btree (expires_at);

ALTER TABLE ONLY public.auth_identities
    ADD CONSTRAINT auth_identities_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.auth_sessions
    ADD CONSTRAINT auth_sessions_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.local_credentials
    ADD CONSTRAINT local_credentials_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.qr_authorizations
    ADD CONSTRAINT qr_authorizations_approver_account_id_user_profiles_account_id_ FOREIGN KEY (approver_account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;
