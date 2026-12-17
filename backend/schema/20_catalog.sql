-- Declarative Spellbook schema: 20_catalog.sql

CREATE TABLE public.catalog_generations (
    id uuid NOT NULL,
    source_type text NOT NULL,
    source_updated_at timestamp with time zone NOT NULL,
    document_count integer DEFAULT 0 NOT NULL,
    schema_version integer DEFAULT 1 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    published_at timestamp with time zone,
    CONSTRAINT catalog_generations_count_check CHECK ((document_count >= 0))
);

CREATE TABLE public.catalog_printings (
    generation_id uuid NOT NULL,
    id uuid NOT NULL,
    oracle_id uuid NOT NULL,
    name text NOT NULL,
    normalized_name text NOT NULL,
    printed_name text NOT NULL,
    lang text NOT NULL,
    set_code text NOT NULL,
    collector_number text NOT NULL,
    rarity text NOT NULL,
    cmc double precision NOT NULL,
    colors text[] NOT NULL,
    card_types text[] NOT NULL,
    legalities jsonb NOT NULL,
    search_name text NOT NULL,
    search_text text NOT NULL,
    document jsonb NOT NULL,
    search_vector tsvector GENERATED ALWAYS AS (to_tsvector('simple'::regconfig, search_text)) STORED,
    color_identity_mask smallint GENERATED ALWAYS AS (
CASE
    WHEN ((document -> 'color_identity'::text) <@ '["W", "U", "B", "R", "G"]'::jsonb) THEN ((((
    CASE
        WHEN ((document -> 'color_identity'::text) @> '"W"'::jsonb) THEN 1
        ELSE 0
    END +
    CASE
        WHEN ((document -> 'color_identity'::text) @> '"U"'::jsonb) THEN 2
        ELSE 0
    END) +
    CASE
        WHEN ((document -> 'color_identity'::text) @> '"B"'::jsonb) THEN 4
        ELSE 0
    END) +
    CASE
        WHEN ((document -> 'color_identity'::text) @> '"R"'::jsonb) THEN 8
        ELSE 0
    END) +
    CASE
        WHEN ((document -> 'color_identity'::text) @> '"G"'::jsonb) THEN 16
        ELSE 0
    END)
    ELSE NULL::integer
END) STORED
);

CREATE TABLE public.catalog_state (
    id integer NOT NULL,
    active_generation uuid,
    previous_generation uuid,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT catalog_state_singleton_check CHECK ((id = 1))
);

ALTER TABLE ONLY public.catalog_generations
    ADD CONSTRAINT catalog_generations_pkey PRIMARY KEY (id);

ALTER TABLE ONLY public.catalog_printings
    ADD CONSTRAINT catalog_printings_generation_id_id_pk PRIMARY KEY (generation_id, id);

ALTER TABLE ONLY public.catalog_state
    ADD CONSTRAINT catalog_state_pkey PRIMARY KEY (id);

CREATE INDEX catalog_printings_card_types_idx ON public.catalog_printings USING gin (card_types);

CREATE INDEX catalog_printings_color_identity_idx ON public.catalog_printings USING btree (generation_id, color_identity_mask);

CREATE INDEX catalog_printings_colors_idx ON public.catalog_printings USING gin (colors);

CREATE INDEX catalog_printings_legalities_idx ON public.catalog_printings USING gin (legalities);

CREATE INDEX catalog_printings_name_idx ON public.catalog_printings USING btree (generation_id, normalized_name);

CREATE INDEX catalog_printings_oracle_idx ON public.catalog_printings USING btree (generation_id, oracle_id);

CREATE INDEX catalog_printings_order_idx ON public.catalog_printings USING btree (generation_id, name, id);

CREATE INDEX catalog_printings_search_name_idx ON public.catalog_printings USING gin (search_name gin_trgm_ops);

CREATE INDEX catalog_printings_search_vector_idx ON public.catalog_printings USING gin (search_vector);

CREATE INDEX catalog_printings_set_collector_idx ON public.catalog_printings USING btree (generation_id, set_code, collector_number);

CREATE INDEX catalog_printings_set_id_idx ON public.catalog_printings USING btree (generation_id, set_code, id);

ALTER TABLE ONLY public.catalog_printings
    ADD CONSTRAINT catalog_printings_generation_id_catalog_generations_id_fk FOREIGN KEY (generation_id) REFERENCES public.catalog_generations(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.catalog_state
    ADD CONSTRAINT catalog_state_active_generation_catalog_generations_id_fk FOREIGN KEY (active_generation) REFERENCES public.catalog_generations(id);

ALTER TABLE ONLY public.catalog_state
    ADD CONSTRAINT catalog_state_previous_generation_catalog_generations_id_fk FOREIGN KEY (previous_generation) REFERENCES public.catalog_generations(id);

INSERT INTO public.catalog_state (id) VALUES (1);
