-- Declarative Spellbook schema: 70_scan.sql

CREATE TABLE public.scan_artifacts (
    id uuid NOT NULL,
    session_id uuid NOT NULL,
    account_id text NOT NULL,
    quality_score integer NOT NULL,
    embedding_model_version text NOT NULL,
    ocr_model_version text NOT NULL,
    status text NOT NULL,
    ocr_name text,
    ocr_set_code text,
    ocr_collector_number text,
    candidate_json jsonb DEFAULT '[]'::jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT scan_artifacts_status_check CHECK ((status = ANY (ARRAY['matched'::text, 'ambiguous'::text, 'no_match'::text, 'failed'::text])))
);

CREATE TABLE public.scan_review_items (
    id uuid NOT NULL,
    session_id uuid NOT NULL,
    scan_artifact_id uuid NOT NULL,
    account_id text NOT NULL,
    catalog_card_id text NOT NULL,
    canonical_card_id text NOT NULL,
    oracle_id text NOT NULL,
    name text NOT NULL,
    set_code text NOT NULL,
    collector_number text NOT NULL,
    image_uri text NOT NULL,
    similarity_score integer NOT NULL,
    ocr_score integer NOT NULL,
    final_score integer NOT NULL,
    match_reason text NOT NULL,
    finish text NOT NULL,
    condition text NOT NULL,
    quantity integer NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT scan_review_items_condition_check CHECK ((condition = ANY (ARRAY['NM'::text, 'LP'::text, 'MP'::text, 'HP'::text, 'DMG'::text]))),
    CONSTRAINT scan_review_items_finish_check CHECK ((finish = ANY (ARRAY['nonfoil'::text, 'foil'::text]))),
    CONSTRAINT scan_review_items_quantity_check CHECK ((quantity > 0))
);

CREATE TABLE public.scan_sessions (
    id uuid NOT NULL,
    account_id text NOT NULL,
    game text NOT NULL,
    status text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT scan_sessions_game_check CHECK ((game = 'mtg'::text)),
    CONSTRAINT scan_sessions_status_check CHECK ((status = ANY (ARRAY['open'::text, 'pending_review'::text, 'committed'::text, 'cancelled'::text])))
);

ALTER TABLE ONLY public.scan_artifacts
    ADD CONSTRAINT scan_artifacts_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.scan_review_items
    ADD CONSTRAINT scan_review_items_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.scan_sessions
    ADD CONSTRAINT scan_sessions_pkey PRIMARY KEY (id);

CREATE INDEX scan_artifacts_account_idx ON public.scan_artifacts USING btree (account_id);

CREATE INDEX scan_artifacts_session_idx ON public.scan_artifacts USING btree (session_id);

CREATE INDEX scan_review_items_account_idx ON public.scan_review_items USING btree (account_id);

CREATE INDEX scan_review_items_artifact_idx ON public.scan_review_items USING btree (scan_artifact_id);

CREATE INDEX scan_review_items_session_idx ON public.scan_review_items USING btree (session_id);

CREATE INDEX scan_sessions_account_game_updated_idx ON public.scan_sessions USING btree (account_id, game, updated_at);

ALTER TABLE ONLY public.scan_artifacts
    ADD CONSTRAINT scan_artifacts_session_id_scan_sessions_id_fk FOREIGN KEY (session_id) REFERENCES public.scan_sessions(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.scan_review_items
    ADD CONSTRAINT scan_review_items_scan_artifact_id_scan_artifacts_id_fk FOREIGN KEY (scan_artifact_id) REFERENCES public.scan_artifacts(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.scan_review_items
    ADD CONSTRAINT scan_review_items_session_id_scan_sessions_id_fk FOREIGN KEY (session_id) REFERENCES public.scan_sessions(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.scan_sessions
    ADD CONSTRAINT scan_sessions_account_id_user_profiles_account_id_fk FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--
