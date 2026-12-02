ALTER TABLE physical_boxes ADD CONSTRAINT physical_boxes_account_id_id_key UNIQUE (account_id, id);
--> statement-breakpoint
CREATE TABLE physical_box_allocations (
    account_id text NOT NULL REFERENCES user_profiles(account_id) ON DELETE CASCADE,
    physical_box_id uuid NOT NULL,
    entry_id uuid NOT NULL REFERENCES inventory_cards(id) ON DELETE CASCADE,
    quantity integer NOT NULL CHECK (quantity > 0),
    updated_at timestamp with time zone NOT NULL DEFAULT now(),
    PRIMARY KEY (physical_box_id, entry_id),
    FOREIGN KEY (account_id, physical_box_id) REFERENCES physical_boxes (account_id, id) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX physical_box_allocations_entry_idx ON physical_box_allocations (account_id, entry_id);
--> statement-breakpoint
CREATE INDEX physical_box_allocations_box_idx ON physical_box_allocations (account_id, physical_box_id);
--> statement-breakpoint
CREATE TABLE physical_box_relocation_requests (
    account_id text NOT NULL REFERENCES user_profiles(account_id) ON DELETE CASCADE,
    request_id uuid NOT NULL,
    request_hash text NOT NULL,
    acknowledgement jsonb NOT NULL,
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, request_id)
);
