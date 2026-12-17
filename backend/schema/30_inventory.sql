-- Declarative Spellbook schema: 30_inventory.sql

CREATE COLLATION public.inventory_root (provider = icu, locale = 'und');

CREATE TABLE public.inventories (
    id uuid NOT NULL,
    account_id text NOT NULL,
    game text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    revision bigint DEFAULT '0'::bigint NOT NULL,
    CONSTRAINT inventories_game_check CHECK ((game = 'mtg'::text))
);

CREATE TABLE public.inventory_cards (
    id uuid NOT NULL,
    inventory_id uuid NOT NULL,
    account_id text NOT NULL,
    game text NOT NULL,
    catalog_card_id text NOT NULL,
    canonical_card_id text NOT NULL,
    name text NOT NULL,
    set_code text NOT NULL,
    image_uri text NOT NULL,
    quantity integer NOT NULL,
    finish text NOT NULL,
    condition text NOT NULL,
    notes text DEFAULT ''::text NOT NULL,
    spellbook_position integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    notes_revision bigint DEFAULT '0'::bigint NOT NULL,
    CONSTRAINT inventory_cards_condition_check CHECK ((condition = ANY (ARRAY['NM'::text, 'LP'::text, 'MP'::text, 'HP'::text, 'DMG'::text]))),
    CONSTRAINT inventory_cards_finish_check CHECK ((finish = ANY (ARRAY['nonfoil'::text, 'foil'::text]))),
    CONSTRAINT inventory_cards_quantity_check CHECK ((quantity > 0)),
    CONSTRAINT inventory_cards_spellbook_position_check CHECK ((spellbook_position >= 0))
);

CREATE TABLE public.inventory_group_memberships (
    group_id uuid NOT NULL,
    entry_id uuid NOT NULL
);

CREATE TABLE public.inventory_groups (
    id uuid NOT NULL,
    inventory_id uuid NOT NULL,
    name text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT inventory_groups_name_check CHECK (((name = btrim(name)) AND ((char_length(name) >= 1) AND (char_length(name) <= 64))))
);

CREATE TABLE public.inventory_mutation_requests (
    account_id text NOT NULL,
    request_id text NOT NULL,
    source text NOT NULL,
    status text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    request_hash text,
    acknowledgement jsonb,
    CONSTRAINT inventory_mutation_requests_source_check CHECK ((source = ANY (ARRAY['mobile'::text, 'web'::text, 'import'::text, 'scan'::text, 'scan_review'::text]))),
    CONSTRAINT inventory_mutation_requests_status_check CHECK ((status = ANY (ARRAY['applied'::text, 'pending'::text, 'rejected'::text])))
);

CREATE TABLE public.inventory_value_days (
    id uuid NOT NULL,
    account_id text NOT NULL,
    game text NOT NULL,
    day date NOT NULL,
    timezone text NOT NULL,
    day_start timestamp with time zone NOT NULL,
    day_end timestamp with time zone NOT NULL,
    observed_at timestamp with time zone NOT NULL,
    inventory_revision bigint DEFAULT '0'::bigint NOT NULL,
    policy_version text DEFAULT 'daily-final-minute-v1'::text NOT NULL,
    estimate jsonb NOT NULL,
    deck_count bigint,
    CONSTRAINT inventory_value_days_deck_count_check CHECK (((deck_count >= 0) AND (deck_count <= '9007199254740991'::bigint))),
    CONSTRAINT inventory_value_days_game_check CHECK ((game = 'mtg'::text)),
    CONSTRAINT inventory_value_days_observation_check CHECK (((observed_at >= (day_end - '00:01:00'::interval)) AND (observed_at < day_end) AND (day_start < day_end)))
);

CREATE TABLE public.inventory_value_holdings (
    day_id uuid NOT NULL,
    printing_id text NOT NULL,
    finish text NOT NULL,
    condition text NOT NULL,
    canonical_card_id text NOT NULL,
    name text NOT NULL,
    set_code text NOT NULL,
    image_uri text NOT NULL,
    quantity integer NOT NULL,
    CONSTRAINT inventory_value_holdings_condition_check CHECK ((condition = ANY (ARRAY['NM'::text, 'LP'::text, 'MP'::text, 'HP'::text, 'DMG'::text]))),
    CONSTRAINT inventory_value_holdings_finish_check CHECK ((finish = ANY (ARRAY['nonfoil'::text, 'foil'::text]))),
    CONSTRAINT inventory_value_holdings_quantity_check CHECK ((quantity > 0))
);

CREATE TABLE public.inventory_value_references (
    day_id uuid NOT NULL,
    printing_id text NOT NULL,
    finish text NOT NULL,
    evidence jsonb NOT NULL,
    CONSTRAINT inventory_value_references_finish_check CHECK ((finish = ANY (ARRAY['nonfoil'::text, 'foil'::text])))
);

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT inventories_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.inventory_cards
    ADD CONSTRAINT inventory_cards_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.inventory_group_memberships
    ADD CONSTRAINT inventory_group_memberships_group_id_entry_id_pk PRIMARY KEY (group_id, entry_id);

ALTER TABLE ONLY public.inventory_groups
    ADD CONSTRAINT inventory_groups_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.inventory_mutation_requests
    ADD CONSTRAINT inventory_mutation_requests_account_id_request_id_pk PRIMARY KEY (account_id, request_id);

ALTER TABLE ONLY public.inventory_value_days
    ADD CONSTRAINT inventory_value_days_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.inventory_value_holdings
    ADD CONSTRAINT inventory_value_holdings_day_id_printing_id_finish_condition_pk PRIMARY KEY (day_id, printing_id, finish, condition);

ALTER TABLE ONLY public.inventory_value_references
    ADD CONSTRAINT inventory_value_references_day_id_printing_id_finish_pk PRIMARY KEY (day_id, printing_id, finish);

CREATE UNIQUE INDEX inventories_account_game_idx ON public.inventories USING btree (account_id, game);

CREATE INDEX inventory_cards_account_game_idx ON public.inventory_cards USING btree (account_id, game);

CREATE INDEX inventory_cards_canonical_card_idx ON public.inventory_cards USING btree (canonical_card_id);

CREATE INDEX inventory_cards_inventory_position_idx ON public.inventory_cards USING btree (inventory_id, spellbook_position);

CREATE UNIQUE INDEX inventory_cards_unique_printing_idx ON public.inventory_cards USING btree (inventory_id, catalog_card_id, finish, condition);

CREATE INDEX inventory_cards_window_name_idx ON public.inventory_cards USING btree (inventory_id, name COLLATE public.inventory_root, set_code COLLATE public.inventory_root);

CREATE INDEX inventory_group_memberships_entry_idx ON public.inventory_group_memberships USING btree (entry_id);

CREATE UNIQUE INDEX inventory_groups_inventory_name_idx ON public.inventory_groups USING btree (inventory_id, lower(name));

CREATE UNIQUE INDEX inventory_value_days_owner_date_idx ON public.inventory_value_days USING btree (account_id, game, day);

ALTER TABLE ONLY public.inventories
    ADD CONSTRAINT inventories_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.inventory_cards
    ADD CONSTRAINT inventory_cards_inventory_id_inventories_id_fk FOREIGN KEY (inventory_id) REFERENCES public.inventories(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.inventory_group_memberships
    ADD CONSTRAINT inventory_group_memberships_entry_id_inventory_cards_id_fk FOREIGN KEY (entry_id) REFERENCES public.inventory_cards(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.inventory_group_memberships
    ADD CONSTRAINT inventory_group_memberships_group_id_inventory_groups_id_fk FOREIGN KEY (group_id) REFERENCES public.inventory_groups(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.inventory_groups
    ADD CONSTRAINT inventory_groups_inventory_id_inventories_id_fk FOREIGN KEY (inventory_id) REFERENCES public.inventories(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.inventory_value_days
    ADD CONSTRAINT inventory_value_days_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.inventory_value_holdings
    ADD CONSTRAINT inventory_value_holdings_day_id_inventory_value_days_id_fk FOREIGN KEY (day_id) REFERENCES public.inventory_value_days(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.inventory_value_references
    ADD CONSTRAINT inventory_value_references_day_id_inventory_value_days_id_fk FOREIGN KEY (day_id) REFERENCES public.inventory_value_days(id) ON DELETE CASCADE;
