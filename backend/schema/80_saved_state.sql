-- Declarative Spellbook schema: 80_saved_state.sql

CREATE FUNCTION public.spellbook_public_values_notify() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
 IF TG_OP = 'UPDATE' AND to_jsonb(NEW) IS NOT DISTINCT FROM to_jsonb(OLD) THEN RETURN NULL; END IF;
 PERFORM pg_notify('spellbook_saved_state','{"public":true,"topic":"values"}');
 RETURN NULL;
END $$;

CREATE FUNCTION public.spellbook_saved_state_notify() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
 row_data jsonb;
 owner_id text;
 topic text := TG_ARGV[0];
BEGIN
 row_data := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
 IF TG_TABLE_NAME = 'user_profiles' AND TG_OP = 'UPDATE' AND
    (to_jsonb(NEW) - 'last_seen_at') IS NOT DISTINCT FROM (to_jsonb(OLD) - 'last_seen_at') THEN
   RETURN NULL;
 END IF;
 owner_id := row_data->>'account_id';
 IF TG_TABLE_NAME = 'inventory_groups' THEN
   SELECT account_id INTO owner_id FROM inventories WHERE id=(row_data->>'inventory_id')::uuid;
 ELSIF TG_TABLE_NAME = 'inventory_group_memberships' THEN
   SELECT i.account_id INTO owner_id FROM inventory_groups g JOIN inventories i ON i.id=g.inventory_id
   WHERE g.id=(row_data->>'group_id')::uuid;
 END IF;
 IF owner_id IS NOT NULL THEN
   PERFORM pg_notify('spellbook_saved_state',json_build_object('accountId',owner_id,'topic',topic)::text);
 END IF;
 IF TG_OP = 'UPDATE' AND row_data->>'account_id' IS DISTINCT FROM to_jsonb(OLD)->>'account_id' AND to_jsonb(OLD)->>'account_id' IS NOT NULL THEN
   PERFORM pg_notify('spellbook_saved_state',json_build_object('accountId',to_jsonb(OLD)->>'account_id','topic',topic)::text);
 END IF;
 RETURN NULL;
END $$;


CREATE TRIGGER saved_state_auth AFTER INSERT OR DELETE ON public.auth_sessions FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('auth');

CREATE TRIGGER saved_state_auth_update AFTER UPDATE ON public.auth_sessions FOR EACH ROW WHEN (((((to_jsonb(new.*) - 'expires_at'::text) - 'last_seen_at'::text) - 'device_name'::text) IS DISTINCT FROM (((to_jsonb(old.*) - 'expires_at'::text) - 'last_seen_at'::text) - 'device_name'::text))) EXECUTE FUNCTION public.spellbook_saved_state_notify('auth');

CREATE TRIGGER saved_state_credentials AFTER INSERT OR DELETE OR UPDATE ON public.local_credentials FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('auth');

CREATE TRIGGER saved_state_deck_cards AFTER INSERT OR DELETE OR UPDATE ON public.deck_cards FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('decks');

CREATE TRIGGER saved_state_decks AFTER INSERT OR DELETE OR UPDATE ON public.decks FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('decks');

CREATE TRIGGER saved_state_inventory AFTER INSERT OR DELETE OR UPDATE ON public.inventories FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('inventory');

CREATE TRIGGER saved_state_inventory_cards AFTER INSERT OR DELETE OR UPDATE ON public.inventory_cards FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('inventory');

CREATE TRIGGER saved_state_inventory_groups AFTER INSERT OR DELETE OR UPDATE ON public.inventory_groups FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('inventory');

CREATE TRIGGER saved_state_inventory_memberships AFTER INSERT OR DELETE OR UPDATE ON public.inventory_group_memberships FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('inventory');

CREATE TRIGGER saved_state_inventory_values AFTER INSERT OR DELETE OR UPDATE ON public.inventory_value_days FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('values');

CREATE TRIGGER saved_state_optional_prices AFTER INSERT OR DELETE OR UPDATE ON public.optional_price_state FOR EACH ROW EXECUTE FUNCTION public.spellbook_public_values_notify();

CREATE TRIGGER saved_state_profile AFTER INSERT OR DELETE OR UPDATE ON public.user_profiles FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('profile');

CREATE TRIGGER saved_state_public_prices AFTER INSERT OR DELETE OR UPDATE ON public.price_state FOR EACH ROW EXECUTE FUNCTION public.spellbook_public_values_notify();

CREATE TRIGGER saved_state_scan_artifacts AFTER INSERT OR DELETE OR UPDATE ON public.scan_artifacts FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('scan');

CREATE TRIGGER saved_state_scan_review AFTER INSERT OR DELETE OR UPDATE ON public.scan_review_items FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('scan');

CREATE TRIGGER saved_state_scan_sessions AFTER INSERT OR DELETE OR UPDATE ON public.scan_sessions FOR EACH ROW EXECUTE FUNCTION public.spellbook_saved_state_notify('scan');
