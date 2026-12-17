-- Declarative Spellbook schema: 40_decks.sql

CREATE TABLE public.deck_cards (
    id uuid NOT NULL,
    deck_id uuid NOT NULL,
    account_id text NOT NULL,
    game text NOT NULL,
    catalog_card_id text NOT NULL,
    canonical_card_id text NOT NULL,
    name text NOT NULL,
    set_code text NOT NULL,
    image_uri text NOT NULL,
    quantity integer NOT NULL,
    role text DEFAULT 'main'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT deck_cards_game_check CHECK ((game = 'mtg'::text)),
    CONSTRAINT deck_cards_quantity_check CHECK ((quantity > 0)),
    CONSTRAINT deck_cards_role_check CHECK ((role = ANY (ARRAY['main'::text, 'sideboard'::text, 'commander'::text, 'companion'::text])))
);

CREATE TABLE public.deck_library_state (
    account_id text NOT NULL,
    revision bigint DEFAULT 0 NOT NULL,
    CONSTRAINT deck_library_revision_check CHECK ((revision >= 0))
);

CREATE TABLE public.deck_mutation_requests (
    account_id text NOT NULL,
    request_id text NOT NULL,
    deck_id uuid NOT NULL,
    source text NOT NULL,
    status text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    request_hash text,
    acknowledgement jsonb,
    CONSTRAINT deck_mutation_requests_source_check CHECK ((source = ANY (ARRAY['mobile'::text, 'web'::text, 'import'::text]))),
    CONSTRAINT deck_mutation_requests_status_check CHECK ((status = ANY (ARRAY['applied'::text, 'pending'::text, 'rejected'::text])))
);

CREATE TABLE public.decks (
    id uuid NOT NULL,
    account_id text NOT NULL,
    game text NOT NULL,
    name text NOT NULL,
    description text DEFAULT ''::text NOT NULL,
    format text DEFAULT 'Commander'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    description_revision bigint DEFAULT 0 NOT NULL,
    composition_revision bigint DEFAULT 0 NOT NULL,
    assembled boolean DEFAULT false NOT NULL,
    auto_refresh_tokens boolean DEFAULT true NOT NULL,
    deck_tokens jsonb,
    CONSTRAINT decks_game_check CHECK ((game = 'mtg'::text))
);

CREATE TABLE public.reference_deck_cards (
    reference_deck_id uuid NOT NULL,
    oracle_id uuid NOT NULL,
    role text NOT NULL,
    quantity integer NOT NULL,
    card_name text NOT NULL,
    CONSTRAINT reference_deck_cards_card_name_check CHECK (((card_name = btrim(card_name)) AND ((char_length(card_name) >= 1) AND (char_length(card_name) <= 200)))),
    CONSTRAINT reference_deck_cards_quantity_check CHECK (((quantity >= 1) AND (quantity <= 1000))),
    CONSTRAINT reference_deck_cards_role_check CHECK ((role = ANY (ARRAY['main'::text, 'sideboard'::text, 'commander'::text, 'companion'::text])))
);

CREATE TABLE public.reference_deck_sources (
    source text NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    last_synced_at timestamp with time zone,
    last_attempt_at timestamp with time zone,
    last_status text DEFAULT 'idle'::text NOT NULL,
    last_error text,
    deck_count integer DEFAULT 0 NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT reference_deck_sources_deck_count_check CHECK ((deck_count >= 0)),
    CONSTRAINT reference_deck_sources_last_status_check CHECK ((last_status = ANY (ARRAY['idle'::text, 'ok'::text, 'failed'::text]))),
    CONSTRAINT reference_deck_sources_source_check CHECK (((source = btrim(source)) AND ((char_length(source) >= 1) AND (char_length(source) <= 64))))
);

CREATE TABLE public.reference_decks (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    source text NOT NULL,
    external_id text NOT NULL,
    name text NOT NULL,
    format text NOT NULL,
    archetype text,
    source_url text,
    meta_share double precision,
    source_updated_at timestamp with time zone,
    synced_at timestamp with time zone DEFAULT now() NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT reference_decks_archetype_check CHECK (((archetype IS NULL) OR ((archetype = btrim(archetype)) AND ((char_length(archetype) >= 1) AND (char_length(archetype) <= 200))))),
    CONSTRAINT reference_decks_external_id_check CHECK (((external_id = btrim(external_id)) AND ((char_length(external_id) >= 1) AND (char_length(external_id) <= 256)))),
    CONSTRAINT reference_decks_format_check CHECK (((format = btrim(format)) AND ((char_length(format) >= 1) AND (char_length(format) <= 64)))),
    CONSTRAINT reference_decks_meta_share_check CHECK (((meta_share IS NULL) OR ((meta_share >= (0)::double precision) AND (meta_share <= (100)::double precision)))),
    CONSTRAINT reference_decks_name_check CHECK (((name = btrim(name)) AND ((char_length(name) >= 1) AND (char_length(name) <= 200)))),
    CONSTRAINT reference_decks_source_check CHECK (((source = btrim(source)) AND ((char_length(source) >= 1) AND (char_length(source) <= 64)))),
    CONSTRAINT reference_decks_source_url_check CHECK (((source_url IS NULL) OR ((char_length(source_url) >= 1) AND (char_length(source_url) <= 1000))))
);

ALTER TABLE ONLY public.deck_cards
    ADD CONSTRAINT deck_cards_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.deck_library_state
    ADD CONSTRAINT deck_library_state_pkey PRIMARY KEY (account_id);

ALTER TABLE ONLY public.deck_mutation_requests
    ADD CONSTRAINT deck_mutation_requests_account_id_request_id_pk PRIMARY KEY (account_id, request_id);

ALTER TABLE ONLY public.decks
    ADD CONSTRAINT decks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.reference_deck_cards
    ADD CONSTRAINT reference_deck_cards_pkey PRIMARY KEY (reference_deck_id, oracle_id, role);

ALTER TABLE ONLY public.reference_deck_sources
    ADD CONSTRAINT reference_deck_sources_pkey PRIMARY KEY (source);

ALTER TABLE ONLY public.reference_decks
    ADD CONSTRAINT reference_decks_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.reference_decks
    ADD CONSTRAINT reference_decks_source_external_id_key UNIQUE (source, external_id);

CREATE INDEX deck_cards_account_game_idx ON public.deck_cards USING btree (account_id, game);

CREATE INDEX deck_cards_deck_idx ON public.deck_cards USING btree (deck_id);

CREATE UNIQUE INDEX deck_cards_unique_card_role_idx ON public.deck_cards USING btree (deck_id, catalog_card_id, role);

CREATE INDEX decks_account_assembled_idx ON public.decks USING btree (account_id, game) WHERE assembled;

CREATE INDEX decks_account_game_updated_idx ON public.decks USING btree (account_id, game, updated_at);

CREATE INDEX reference_deck_cards_oracle_idx ON public.reference_deck_cards USING btree (oracle_id);

CREATE INDEX reference_decks_format_idx ON public.reference_decks USING btree (format, meta_share DESC NULLS LAST, name, id);

CREATE INDEX reference_decks_source_format_idx ON public.reference_decks USING btree (source, format);

ALTER TABLE ONLY public.deck_cards
    ADD CONSTRAINT deck_cards_deck_id_decks_id_fk FOREIGN KEY (deck_id) REFERENCES public.decks(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.deck_library_state
    ADD CONSTRAINT deck_library_state_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.deck_mutation_requests
    ADD CONSTRAINT deck_mutation_requests_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.decks
    ADD CONSTRAINT decks_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.reference_deck_cards
    ADD CONSTRAINT reference_deck_cards_reference_deck_id_fkey FOREIGN KEY (reference_deck_id) REFERENCES public.reference_decks(id) ON DELETE CASCADE;
