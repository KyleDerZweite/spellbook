-- Declarative Spellbook schema: 60_physical_boxes.sql

CREATE TABLE public.physical_box_allocations (
    account_id text NOT NULL,
    physical_box_id uuid NOT NULL,
    entry_id uuid NOT NULL,
    quantity integer NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT physical_box_allocations_quantity_check CHECK ((quantity > 0))
);

CREATE TABLE public.physical_box_relocation_requests (
    account_id text NOT NULL,
    request_id uuid NOT NULL,
    request_hash text NOT NULL,
    acknowledgement jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE public.physical_boxes (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    account_id text NOT NULL,
    request_id uuid NOT NULL,
    creation_name text NOT NULL,
    name text NOT NULL,
    condition jsonb,
    CONSTRAINT physical_boxes_condition_check CHECK (((jsonb_typeof(condition) = 'array'::text) AND ((jsonb_array_length(condition) >= 1) AND (jsonb_array_length(condition) <= 3)))),
    CONSTRAINT physical_boxes_name_check CHECK (((name = btrim(name)) AND ((char_length(name) >= 1) AND (char_length(name) <= 64))))
);

ALTER TABLE ONLY public.physical_box_allocations
    ADD CONSTRAINT physical_box_allocations_pkey PRIMARY KEY (physical_box_id, entry_id);

ALTER TABLE ONLY public.physical_box_relocation_requests
    ADD CONSTRAINT physical_box_relocation_requests_pkey PRIMARY KEY (account_id, request_id);

ALTER TABLE ONLY public.physical_boxes
    ADD CONSTRAINT physical_boxes_account_id_id_key UNIQUE (account_id, id);

ALTER TABLE ONLY public.physical_boxes
    ADD CONSTRAINT physical_boxes_account_id_request_id_key UNIQUE (account_id, request_id);

ALTER TABLE ONLY public.physical_boxes
    ADD CONSTRAINT physical_boxes_pkey PRIMARY KEY (id);

CREATE INDEX physical_box_allocations_box_idx ON public.physical_box_allocations USING btree (account_id, physical_box_id);

CREATE INDEX physical_box_allocations_entry_idx ON public.physical_box_allocations USING btree (account_id, entry_id);

CREATE INDEX physical_boxes_account_idx ON public.physical_boxes USING btree (account_id, name, id);

ALTER TABLE ONLY public.physical_box_allocations
    ADD CONSTRAINT physical_box_allocations_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.physical_box_allocations
    ADD CONSTRAINT physical_box_allocations_account_id_physical_box_id_fkey FOREIGN KEY (account_id, physical_box_id) REFERENCES public.physical_boxes(account_id, id) ON DELETE CASCADE;

ALTER TABLE ONLY public.physical_box_allocations
    ADD CONSTRAINT physical_box_allocations_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES public.inventory_cards(id) ON DELETE CASCADE;

ALTER TABLE ONLY public.physical_box_relocation_requests
    ADD CONSTRAINT physical_box_relocation_requests_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;

ALTER TABLE ONLY public.physical_boxes
    ADD CONSTRAINT physical_boxes_account_id_fkey FOREIGN KEY (account_id) REFERENCES public.user_profiles(account_id) ON DELETE CASCADE;
