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

CREATE TABLE public.oauth_clients (
    client_id text NOT NULL,
    client_name text NOT NULL,
    redirect_uris text[] NOT NULL,
    client_uri text,
    logo_uri text,
    is_cimd boolean DEFAULT false NOT NULL,
    metadata_fetched_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT oauth_clients_client_id_check CHECK (((char_length(client_id) >= 1) AND (char_length(client_id) <= 2048))),
    CONSTRAINT oauth_clients_client_name_check CHECK (((char_length(client_name) >= 1) AND (char_length(client_name) <= 200))),
    CONSTRAINT oauth_clients_redirect_uris_check CHECK (((cardinality(redirect_uris) >= 1) AND (cardinality(redirect_uris) <= 10)))
);

CREATE TABLE public.oauth_grants (
    id uuid NOT NULL,
    account_id text NOT NULL,
    client_id text NOT NULL,
    scopes text[] NOT NULL,
    resource text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    last_used_at timestamp with time zone,
    CONSTRAINT oauth_grants_resource_check CHECK (((char_length(resource) >= 1) AND (char_length(resource) <= 2048))),
    CONSTRAINT oauth_grants_scopes_check CHECK ((cardinality(scopes) >= 1))
);

CREATE TABLE public.oauth_authorization_codes (
    code_hash text NOT NULL,
    grant_id uuid NOT NULL,
    account_id text NOT NULL,
    client_id text NOT NULL,
    redirect_uri text NOT NULL,
    scopes text[] NOT NULL,
    resource text NOT NULL,
    code_challenge text NOT NULL,
    code_challenge_method text DEFAULT 'S256'::text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    consumed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT oauth_authorization_codes_challenge_check CHECK (((code_challenge_method = 'S256'::text) AND (char_length(code_challenge) >= 43) AND (char_length(code_challenge) <= 128))),
    CONSTRAINT oauth_authorization_codes_code_hash_check CHECK ((char_length(code_hash) = 64)),
    CONSTRAINT oauth_authorization_codes_resource_check CHECK (((char_length(resource) >= 1) AND (char_length(resource) <= 2048))),
    CONSTRAINT oauth_authorization_codes_scopes_check CHECK ((cardinality(scopes) >= 1))
);

CREATE TABLE public.oauth_refresh_tokens (
    token_hash text NOT NULL,
    grant_id uuid NOT NULL,
    scopes text[] NOT NULL,
    resource text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    rotated_at timestamp with time zone,
    CONSTRAINT oauth_refresh_tokens_resource_check CHECK (((char_length(resource) >= 1) AND (char_length(resource) <= 2048))),
    CONSTRAINT oauth_refresh_tokens_scopes_check CHECK ((cardinality(scopes) >= 1)),
    CONSTRAINT oauth_refresh_tokens_token_hash_check CHECK ((char_length(token_hash) = 64))
);

CREATE TABLE public.oauth_server_keys (
    id integer NOT NULL,
    token_secret text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT oauth_server_keys_secret_check CHECK ((char_length(token_secret) >= 32)),
    CONSTRAINT oauth_server_keys_singleton_check CHECK ((id = 1))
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

ALTER TABLE ONLY public.oauth_clients
    ADD CONSTRAINT oauth_clients_pkey PRIMARY KEY (client_id);

ALTER TABLE ONLY public.oauth_grants
    ADD CONSTRAINT oauth_grants_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.oauth_authorization_codes
    ADD CONSTRAINT oauth_authorization_codes_pkey PRIMARY KEY (code_hash);

ALTER TABLE ONLY public.oauth_refresh_tokens
    ADD CONSTRAINT oauth_refresh_tokens_pkey PRIMARY KEY (token_hash);

ALTER TABLE ONLY public.oauth_server_keys
    ADD CONSTRAINT oauth_server_keys_pkey PRIMARY KEY (id);

CREATE INDEX auth_identities_account_idx ON public.auth_identities USING btree (account_id);

CREATE UNIQUE INDEX auth_identities_provider_subject_idx ON public.auth_identities USING btree (provider_type, issuer, subject);

CREATE INDEX auth_sessions_account_idx ON public.auth_sessions USING btree (account_id);

CREATE UNIQUE INDEX auth_sessions_device_idx ON public.auth_sessions USING btree (device_id) WHERE (device_id IS NOT NULL);

CREATE INDEX qr_authorizations_expiry_idx ON public.qr_authorizations USING btree (expires_at);

CREATE INDEX oauth_grants_account_idx ON public.oauth_grants USING btree (account_id);

CREATE INDEX oauth_grants_client_idx ON public.oauth_grants USING btree (client_id);

CREATE INDEX oauth_authorization_codes_grant_idx ON public.oauth_authorization_codes USING btree (grant_id);

CREATE INDEX oauth_authorization_codes_expiry_idx ON public.oauth_authorization_codes USING btree (expires_at);

CREATE INDEX oauth_refresh_tokens_grant_idx ON public.oauth_refresh_tokens USING btree (grant_id);

CREATE INDEX oauth_refresh_tokens_expiry_idx ON public.oauth_refresh_tokens USING btree (expires_at);

ALTER TABLE ONLY public.auth_identities
    ADD CONSTRAINT auth_identities_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.auth_sessions
    ADD CONSTRAINT auth_sessions_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.local_credentials
    ADD CONSTRAINT local_credentials_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.qr_authorizations
    ADD CONSTRAINT qr_authorizations_approver_account_id_user_profiles_account_id_ FOREIGN KEY (approver_account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.oauth_grants
    ADD CONSTRAINT oauth_grants_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.oauth_grants
    ADD CONSTRAINT oauth_grants_client_id_oauth_clients_client_id_fk FOREIGN KEY (client_id) REFERENCES public.oauth_clients(client_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.oauth_authorization_codes
    ADD CONSTRAINT oauth_authorization_codes_grant_id_oauth_grants_id_fk FOREIGN KEY (grant_id) REFERENCES public.oauth_grants(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.oauth_refresh_tokens
    ADD CONSTRAINT oauth_refresh_tokens_grant_id_oauth_grants_id_fk FOREIGN KEY (grant_id) REFERENCES public.oauth_grants(id) ON DELETE CASCADE;
