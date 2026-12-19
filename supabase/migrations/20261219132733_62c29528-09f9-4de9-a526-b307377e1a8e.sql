CREATE TYPE public.order_environment AS ENUM ('test', 'production');
CREATE TYPE public.order_status AS ENUM ('pending_payment', 'paid', 'preparing', 'shipped', 'delivered', 'canceled', 'expired', 'needs_review');
CREATE TYPE public.order_payment_status AS ENUM ('not_started', 'pending', 'approved', 'declined', 'expired', 'refund_pending', 'partially_refunded', 'refunded');
CREATE TYPE public.stock_reservation_status AS ENUM ('active', 'released', 'consumed', 'expired');
CREATE TYPE public.order_actor_type AS ENUM ('admin', 'system', 'provider');

ALTER TABLE public.products ADD COLUMN is_test boolean NOT NULL DEFAULT false;
ALTER TABLE public.products ADD CONSTRAINT products_test_not_active_chk CHECK (NOT (is_test AND status = 'active')) NOT VALID;
ALTER TABLE public.products VALIDATE CONSTRAINT products_test_not_active_chk;

CREATE OR REPLACE FUNCTION public.is_product_public(_product_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.products p
    JOIN public.categories c ON c.id = p.category_id
    WHERE p.id = _product_id AND p.status = 'active' AND c.is_active AND NOT p.is_test
  )
$function$;

CREATE TABLE public.customers (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name text NOT NULL,
  email text NOT NULL,
  phone text,
  environment public.order_environment NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT customers_full_name_check CHECK (length(btrim(full_name)) >= 3),
  CONSTRAINT customers_email_check CHECK (position('@' IN email) > 1)
);
GRANT SELECT ON public.customers TO authenticated;
GRANT ALL ON public.customers TO service_role;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read customers" ON public.customers FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)));
CREATE INDEX customers_environment_idx ON public.customers (environment);

CREATE TABLE public.orders (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  public_code text NOT NULL UNIQUE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  environment public.order_environment NOT NULL,
  status public.order_status NOT NULL DEFAULT 'pending_payment',
  payment_status public.order_payment_status NOT NULL DEFAULT 'not_started',
  subtotal_cents integer NOT NULL,
  shipping_cents integer,
  discount_cents integer NOT NULL DEFAULT 0,
  total_cents integer,
  currency text NOT NULL DEFAULT 'BRL',
  reservation_expires_at timestamptz,
  review_deadline_at timestamptz,
  address_snapshot jsonb,
  shipping_snapshot jsonb,
  payment_snapshot jsonb,
  operation_id uuid NOT NULL UNIQUE,
  request_fingerprint text NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_public_code_check CHECK (public_code ~ '^[A-Z2-9]{12}$'),
  CONSTRAINT orders_subtotal_check CHECK (subtotal_cents > 0),
  CONSTRAINT orders_shipping_check CHECK (shipping_cents IS NULL OR shipping_cents >= 0),
  CONSTRAINT orders_discount_check CHECK (discount_cents >= 0),
  CONSTRAINT orders_currency_check CHECK (currency = 'BRL'),
  CONSTRAINT orders_total_requires_shipping_chk CHECK (
    (shipping_cents IS NULL AND total_cents IS NULL) OR
    (shipping_cents IS NOT NULL AND total_cents = subtotal_cents + shipping_cents - discount_cents)
  )
);
GRANT SELECT ON public.orders TO authenticated;
GRANT ALL ON public.orders TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read orders" ON public.orders FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)));
CREATE INDEX orders_customer_id_idx ON public.orders (customer_id);
CREATE INDEX orders_environment_status_idx ON public.orders (environment, status);
CREATE INDEX orders_reservation_expiry_idx ON public.orders (reservation_expires_at) WHERE status = 'pending_payment';
CREATE INDEX orders_review_expiry_idx ON public.orders (review_deadline_at) WHERE status = 'needs_review';

CREATE TABLE public.order_items (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  product_name_snapshot text NOT NULL,
  sku_snapshot text NOT NULL,
  size_snapshot text,
  color_snapshot text,
  unit_price_cents integer NOT NULL,
  price_source text NOT NULL,
  quantity integer NOT NULL,
  line_total_cents integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_items_variant_unique UNIQUE (order_id, variant_id),
  CONSTRAINT order_items_price_check CHECK (unit_price_cents > 0),
  CONSTRAINT order_items_price_source_check CHECK (price_source IN ('variant', 'sale', 'regular')),
  CONSTRAINT order_items_quantity_check CHECK (quantity BETWEEN 1 AND 20),
  CONSTRAINT order_items_total_check CHECK (line_total_cents = unit_price_cents * quantity)
);
GRANT SELECT ON public.order_items TO authenticated;
GRANT ALL ON public.order_items TO service_role;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read order_items" ON public.order_items FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)));
CREATE INDEX order_items_product_id_idx ON public.order_items (product_id);
CREATE INDEX order_items_variant_id_idx ON public.order_items (variant_id);

CREATE TABLE public.order_status_history (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  from_status public.order_status,
  to_status public.order_status NOT NULL,
  from_payment_status public.order_payment_status,
  to_payment_status public.order_payment_status NOT NULL,
  actor_type public.order_actor_type NOT NULL,
  actor_id uuid,
  reason text,
  notes text,
  operation_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_status_history_operation_unique UNIQUE (order_id, operation_id)
);
GRANT SELECT ON public.order_status_history TO authenticated;
GRANT ALL ON public.order_status_history TO service_role;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read order_status_history" ON public.order_status_history FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)));

CREATE TABLE public.stock_reservations (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  quantity integer NOT NULL,
  status public.stock_reservation_status NOT NULL DEFAULT 'active',
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stock_reservations_order_variant_unique UNIQUE (order_id, variant_id),
  CONSTRAINT stock_reservations_quantity_check CHECK (quantity BETWEEN 1 AND 20)
);
GRANT SELECT ON public.stock_reservations TO authenticated;
GRANT ALL ON public.stock_reservations TO service_role;
ALTER TABLE public.stock_reservations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read stock_reservations" ON public.stock_reservations FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)));
CREATE INDEX stock_reservations_variant_status_idx ON public.stock_reservations (variant_id, status);
CREATE INDEX stock_reservations_expiry_idx ON public.stock_reservations (expires_at) WHERE status = 'active';

CREATE TABLE public.order_access_tokens (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_access_tokens_hash_check CHECK (token_hash ~ '^[0-9a-f]{64}$')
);
GRANT SELECT ON public.order_access_tokens TO authenticated;
GRANT ALL ON public.order_access_tokens TO service_role;
ALTER TABLE public.order_access_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read order_access_tokens" ON public.order_access_tokens FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)));

CREATE TABLE public.order_status_transitions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  from_status public.order_status NOT NULL,
  to_status public.order_status NOT NULL,
  from_payment_status public.order_payment_status NOT NULL,
  to_payment_status public.order_payment_status NOT NULL,
  actor_type public.order_actor_type NOT NULL,
  stock_effect text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_status_transitions_effect_check CHECK (stock_effect IN ('keep', 'release_cancel', 'release_expiry', 'release_review'))
);
GRANT SELECT ON public.order_status_transitions TO authenticated;
GRANT ALL ON public.order_status_transitions TO service_role;
ALTER TABLE public.order_status_transitions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read order_status_transitions" ON public.order_status_transitions FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)));

CREATE TABLE public.commerce_settings (
  id boolean NOT NULL DEFAULT true PRIMARY KEY,
  reservation_minutes integer NOT NULL DEFAULT 30,
  review_hold_hours integer NOT NULL DEFAULT 24,
  production_orders_enabled boolean NOT NULL DEFAULT false,
  test_orders_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT commerce_settings_singleton CHECK (id),
  CONSTRAINT commerce_settings_reservation_check CHECK (reservation_minutes BETWEEN 1 AND 1440),
  CONSTRAINT commerce_settings_review_check CHECK (review_hold_hours BETWEEN 1 AND 168)
);
GRANT SELECT ON public.commerce_settings TO authenticated;
GRANT ALL ON public.commerce_settings TO service_role;
ALTER TABLE public.commerce_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read commerce_settings" ON public.commerce_settings FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)));

CREATE TABLE public.order_job_runs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  processed integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  error_summary text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT order_job_runs_processed_check CHECK (processed >= 0),
  CONSTRAINT order_job_runs_failed_check CHECK (failed >= 0)
);
GRANT SELECT ON public.order_job_runs TO authenticated;
GRANT ALL ON public.order_job_runs TO service_role;
ALTER TABLE public.order_job_runs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admin read order_job_runs" ON public.order_job_runs FOR SELECT TO authenticated USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)));

INSERT INTO public.commerce_settings (reservation_minutes, review_hold_hours, production_orders_enabled, test_orders_enabled)
VALUES (30, 24, false, false);

INSERT INTO public.order_status_transitions
  (from_status, to_status, from_payment_status, to_payment_status, actor_type, stock_effect)
VALUES
  ('pending_payment', 'canceled', 'not_started', 'not_started', 'admin', 'release_cancel'),
  ('pending_payment', 'expired', 'not_started', 'not_started', 'system', 'release_expiry'),
  ('pending_payment', 'needs_review', 'not_started', 'not_started', 'admin', 'keep'),
  ('pending_payment', 'needs_review', 'not_started', 'not_started', 'system', 'keep'),
  ('needs_review', 'pending_payment', 'not_started', 'not_started', 'admin', 'keep'),
  ('needs_review', 'canceled', 'not_started', 'not_started', 'admin', 'release_review'),
  ('needs_review', 'canceled', 'not_started', 'not_started', 'system', 'release_review');

CREATE OR REPLACE FUNCTION public.prevent_order_append_only_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  RAISE EXCEPTION 'ORDER_APPEND_ONLY: Este histórico não pode ser alterado ou removido' USING ERRCODE = '42501';
END;
$function$;

CREATE TRIGGER order_items_append_only BEFORE UPDATE OR DELETE ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.prevent_order_append_only_mutation();
CREATE TRIGGER order_status_history_append_only BEFORE UPDATE OR DELETE ON public.order_status_history
FOR EACH ROW EXECUTE FUNCTION public.prevent_order_append_only_mutation();

CREATE OR REPLACE FUNCTION public.guard_order_environment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
BEGIN
  IF NEW.environment IS DISTINCT FROM OLD.environment THEN
    RAISE EXCEPTION 'ORDER_ENVIRONMENT_IMMUTABLE: O ambiente do pedido não pode ser alterado' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;
CREATE TRIGGER orders_environment_immutable BEFORE UPDATE ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.guard_order_environment();

CREATE TRIGGER customers_updated BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER orders_updated BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER order_items_updated BEFORE UPDATE ON public.order_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER order_status_history_updated BEFORE UPDATE ON public.order_status_history FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER stock_reservations_updated BEFORE UPDATE ON public.stock_reservations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER order_access_tokens_updated BEFORE UPDATE ON public.order_access_tokens FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER order_status_transitions_updated BEFORE UPDATE ON public.order_status_transitions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER commerce_settings_updated BEFORE UPDATE ON public.commerce_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER order_job_runs_updated BEFORE UPDATE ON public.order_job_runs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();