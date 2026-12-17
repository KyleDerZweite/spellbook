-- Declarative Spellbook schema: 50_pricing.sql

CREATE TABLE public.optional_price_observations (
    publication_id uuid NOT NULL,
    printing_id uuid NOT NULL,
    finish text NOT NULL,
    measure text NOT NULL,
    amount numeric,
    raw_value text,
    supported boolean NOT NULL,
    provider_id text,
    english_printing_id uuid,
    mapping_reason text,
    CONSTRAINT optional_price_observations_amount_check CHECK (((amount >= (0)::numeric) AND (amount <> ALL (ARRAY['NaN'::numeric, 'Infinity'::numeric])))),
    CONSTRAINT optional_price_observations_finish_check CHECK ((finish = ANY (ARRAY['nonfoil'::text, 'foil'::text])))
);

CREATE TABLE public.optional_price_printings (
    publication_id uuid NOT NULL,
    printing_id uuid NOT NULL,
    identity jsonb NOT NULL,
    finishes text[] NOT NULL,
    variant_key text
);

CREATE TABLE public.optional_price_publications (
    id uuid NOT NULL,
    source text NOT NULL,
    time_precision text NOT NULL,
    source_instant timestamp with time zone,
    source_date date,
    descriptor jsonb NOT NULL,
    payload_digest text NOT NULL,
    extractor_version integer NOT NULL,
    mapping_version integer NOT NULL,
    ingested_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT optional_price_publications_source_check CHECK ((source = ANY (ARRAY['Cardmarket'::text, 'MTGJSON'::text]))),
    CONSTRAINT optional_price_publications_time_check CHECK ((((time_precision = 'Instant'::text) AND (source_instant IS NOT NULL) AND (source_date IS NULL)) OR ((time_precision = 'Day'::text) AND (source_date IS NOT NULL) AND (source_instant IS NULL)))),
    CONSTRAINT optional_price_publications_time_precision_check CHECK ((time_precision = ANY (ARRAY['Instant'::text, 'Day'::text])))
);

CREATE TABLE public.optional_price_state (
    source text NOT NULL,
    enabled boolean DEFAULT false NOT NULL,
    active_publication uuid,
    previous_publication uuid,
    refresh_status jsonb DEFAULT '{"kind": "NeverAttempted"}'::jsonb NOT NULL,
    CONSTRAINT optional_price_state_source_check CHECK ((source = ANY (ARRAY['Cardmarket'::text, 'MTGJSON'::text])))
);

CREATE TABLE public.price_history_days (
    source text NOT NULL,
    day date NOT NULL,
    source_instant timestamp with time zone,
    publication_id uuid NOT NULL,
    ingested_at timestamp with time zone NOT NULL,
    CONSTRAINT price_history_days_source_check CHECK ((source = ANY (ARRAY['Scryfall'::text, 'Cardmarket'::text, 'MTGJSON'::text])))
);

CREATE TABLE public.price_history_printings (
    publication_id uuid NOT NULL,
    printing_id uuid NOT NULL,
    identity jsonb NOT NULL,
    variant_key text
);

CREATE TABLE public.price_history_publications (
    publication_id uuid NOT NULL,
    source text NOT NULL,
    evidence jsonb NOT NULL,
    CONSTRAINT price_history_publications_source_check CHECK ((source = ANY (ARRAY['Scryfall'::text, 'Cardmarket'::text, 'MTGJSON'::text])))
);

CREATE TABLE public.price_observations (
    publication_id uuid NOT NULL,
    printing_id uuid NOT NULL,
    finish text NOT NULL,
    measure text NOT NULL,
    amount numeric,
    raw_value text,
    supported boolean NOT NULL,
    english_printing_id uuid,
    mapping_reason text,
    CONSTRAINT price_observations_amount_check CHECK (((amount >= (0)::numeric) AND (amount <> 'NaN'::numeric) AND (amount <> 'Infinity'::numeric))),
    CONSTRAINT price_observations_finish_check CHECK ((finish = ANY (ARRAY['nonfoil'::text, 'foil'::text])))
);

CREATE TABLE public.price_printings (
    publication_id uuid NOT NULL,
    id uuid NOT NULL,
    oracle_id uuid NOT NULL,
    set_id uuid NOT NULL,
    set_code text NOT NULL,
    collector_number text NOT NULL,
    lang text NOT NULL,
    finishes text[] NOT NULL,
    variant_key text,
    identity jsonb NOT NULL,
    links jsonb NOT NULL
);

CREATE TABLE public.price_publications (
    id uuid NOT NULL,
    catalog_generation_id uuid NOT NULL,
    descriptor jsonb NOT NULL,
    source_type text NOT NULL,
    source_updated_at timestamp with time zone NOT NULL,
    payload_digest text NOT NULL,
    extractor_version integer NOT NULL,
    mapping_version integer NOT NULL,
    ingested_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.price_source_history (
    source text NOT NULL,
    printing_id uuid NOT NULL,
    finish text NOT NULL,
    day date NOT NULL,
    time_precision text NOT NULL,
    source_instant timestamp with time zone,
    amount numeric NOT NULL,
    measure text NOT NULL,
    raw_value text,
    provider_id text,
    publication_id uuid NOT NULL,
    evidence jsonb NOT NULL,
    CONSTRAINT price_source_history_amount_check CHECK (((amount >= (0)::numeric) AND (amount <> ALL (ARRAY['NaN'::numeric, 'Infinity'::numeric])))),
    CONSTRAINT price_source_history_finish_check CHECK ((finish = ANY (ARRAY['nonfoil'::text, 'foil'::text]))),
    CONSTRAINT price_source_history_source_check CHECK ((source = ANY (ARRAY['Scryfall'::text, 'Cardmarket'::text, 'MTGJSON'::text]))),
    CONSTRAINT price_source_history_time_check CHECK ((((time_precision = 'Instant'::text) AND (source_instant IS NOT NULL)) OR ((time_precision = 'Day'::text) AND (source_instant IS NULL)))),
    CONSTRAINT price_source_history_time_precision_check CHECK ((time_precision = ANY (ARRAY['Instant'::text, 'Day'::text])))
);

CREATE TABLE public.price_state (
    id integer NOT NULL,
    active_publication uuid,
    previous_publication uuid,
    refresh_status jsonb DEFAULT '{"kind": "NeverAttempted"}'::jsonb NOT NULL,
    CONSTRAINT price_state_id_check CHECK ((id = 1))
);

ALTER TABLE ONLY public.optional_price_observations
    ADD CONSTRAINT optional_price_observations_publication_id_printing_id_finish_p PRIMARY KEY (publication_id, printing_id, finish);

ALTER TABLE ONLY public.optional_price_printings
    ADD CONSTRAINT optional_price_printings_publication_id_printing_id_pk PRIMARY KEY (publication_id, printing_id);

ALTER TABLE ONLY public.optional_price_publications
    ADD CONSTRAINT optional_price_publications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.optional_price_state
    ADD CONSTRAINT optional_price_state_pkey PRIMARY KEY (source);

ALTER TABLE ONLY public.price_history_days
    ADD CONSTRAINT price_history_days_source_day_pk PRIMARY KEY (source, day);

ALTER TABLE ONLY public.price_history_printings
    ADD CONSTRAINT price_history_printings_publication_id_printing_id_pk PRIMARY KEY (publication_id, printing_id);

ALTER TABLE ONLY public.price_history_publications
    ADD CONSTRAINT price_history_publications_pkey PRIMARY KEY (publication_id);

ALTER TABLE ONLY public.price_observations
    ADD CONSTRAINT price_observations_publication_id_printing_id_finish_measure_pk PRIMARY KEY (publication_id, printing_id, finish, measure);

ALTER TABLE ONLY public.price_printings
    ADD CONSTRAINT price_printings_publication_id_id_pk PRIMARY KEY (publication_id, id);

ALTER TABLE ONLY public.price_publications
    ADD CONSTRAINT price_publications_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.price_source_history
    ADD CONSTRAINT price_source_history_source_printing_id_finish_day_pk PRIMARY KEY (source, printing_id, finish, day);

ALTER TABLE ONLY public.price_state
    ADD CONSTRAINT price_state_pkey PRIMARY KEY (id);

CREATE INDEX price_printings_variant_idx ON public.price_printings USING btree (publication_id, variant_key, lang);

CREATE INDEX price_source_history_publication ON public.price_source_history USING btree (source, publication_id);

CREATE INDEX price_source_history_window ON public.price_source_history USING btree (printing_id, finish, day, source);

ALTER TABLE ONLY public.optional_price_observations
    ADD CONSTRAINT optional_price_observations_publication_id_optional_price_publi FOREIGN KEY (publication_id) REFERENCES public.optional_price_publications(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.optional_price_printings
    ADD CONSTRAINT optional_price_printings_publication_id_optional_price_publicat FOREIGN KEY (publication_id) REFERENCES public.optional_price_publications(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.optional_price_state
    ADD CONSTRAINT optional_price_state_active_publication_optional_price_publicat FOREIGN KEY (active_publication) REFERENCES public.optional_price_publications(id);

ALTER TABLE ONLY public.optional_price_state
    ADD CONSTRAINT optional_price_state_previous_publication_optional_price_public FOREIGN KEY (previous_publication) REFERENCES public.optional_price_publications(id);

ALTER TABLE ONLY public.price_history_printings
    ADD CONSTRAINT price_history_printings_publication_id_price_history_publicatio FOREIGN KEY (publication_id) REFERENCES public.price_history_publications(publication_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.price_observations
    ADD CONSTRAINT price_observations_publication_id_price_publications_id_fk FOREIGN KEY (publication_id) REFERENCES public.price_publications(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.price_printings
    ADD CONSTRAINT price_printings_publication_id_price_publications_id_fk FOREIGN KEY (publication_id) REFERENCES public.price_publications(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.price_state
    ADD CONSTRAINT price_state_active_publication_price_publications_id_fk FOREIGN KEY (active_publication) REFERENCES public.price_publications(id);

ALTER TABLE ONLY public.price_state
    ADD CONSTRAINT price_state_previous_publication_price_publications_id_fk FOREIGN KEY (previous_publication) REFERENCES public.price_publications(id);

INSERT INTO public.price_state (id) VALUES (1);

INSERT INTO public.optional_price_state (source) VALUES ('Cardmarket'), ('MTGJSON');
