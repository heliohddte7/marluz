-- 1. Enum de tipos de movimentação
CREATE TYPE public.stock_movement_type AS ENUM (
  'opening_balance',
  'entry',
  'exit',
  'adjustment'
);

-- 2. Perfis administrativos (exibição do responsável no histórico)
CREATE TABLE public.admin_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.admin_profiles TO authenticated;
GRANT ALL ON public.admin_profiles TO service_role;

ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin read admin_profiles"
  ON public.admin_profiles FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

CREATE POLICY "admin insert own profile"
  ON public.admin_profiles FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );

CREATE POLICY "admin update own profile"
  ON public.admin_profiles FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND (SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role))
  );

CREATE TRIGGER admin_profiles_updated
  BEFORE UPDATE ON public.admin_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. Tabela de movimentações de estoque (histórico imutável)
CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_id uuid NOT NULL UNIQUE,
  request_fingerprint text NOT NULL,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  movement_type public.stock_movement_type NOT NULL,
  quantity_delta integer NOT NULL,
  previous_stock integer NOT NULL CHECK (previous_stock >= 0),
  resulting_stock integer NOT NULL CHECK (resulting_stock >= 0),
  reason text NOT NULL,
  notes text,
  reference_type text,
  reference_id text,
  sku_snapshot text NOT NULL,
  product_name_snapshot text NOT NULL,
  size_snapshot text,
  color_snapshot text,
  performed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT stock_movements_math_chk CHECK (resulting_stock = previous_stock + quantity_delta),
  CONSTRAINT stock_movements_delta_chk CHECK (
    (movement_type = 'opening_balance' AND quantity_delta >= 0) OR
    (movement_type = 'entry' AND quantity_delta > 0) OR
    (movement_type = 'exit' AND quantity_delta < 0) OR
    (movement_type = 'adjustment' AND quantity_delta <> 0)
  ),
  CONSTRAINT stock_movements_reason_chk CHECK (
    (movement_type = 'opening_balance' AND reason = 'opening_balance') OR
    (movement_type = 'entry' AND reason IN ('receipt', 'customer_return', 'other_entry')) OR
    (movement_type = 'exit' AND reason IN ('loss', 'damage', 'sample_internal', 'other_exit')) OR
    (movement_type = 'adjustment' AND reason IN ('physical_count', 'discrepancy_fix'))
  )
);

-- No máximo um opening_balance por variante (inclusive com saldo zero)
CREATE UNIQUE INDEX stock_movements_one_opening_uq
  ON public.stock_movements (variant_id)
  WHERE movement_type = 'opening_balance';

CREATE INDEX stock_movements_variant_created_idx ON public.stock_movements (variant_id, created_at DESC);
CREATE INDEX stock_movements_product_created_idx ON public.stock_movements (product_id, created_at DESC);
CREATE INDEX stock_movements_created_idx ON public.stock_movements (created_at DESC);
CREATE INDEX stock_movements_performed_by_idx ON public.stock_movements (performed_by);
CREATE INDEX stock_movements_type_idx ON public.stock_movements (movement_type);

REVOKE ALL ON public.stock_movements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.stock_movements TO authenticated;
GRANT ALL ON public.stock_movements TO service_role;

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin read stock_movements"
  ON public.stock_movements FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));

-- Imutabilidade absoluta do histórico
CREATE OR REPLACE FUNCTION public.prevent_stock_movement_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'STOCK_IMMUTABLE: O histórico de movimentações de estoque é imutável; registre uma movimentação compensatória'
    USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER stock_movements_immutable
  BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW EXECUTE FUNCTION public.prevent_stock_movement_mutation();

-- 4. Restrição de privilégios por coluna e gatilhos de proteção em product_variants
REVOKE UPDATE ON public.product_variants FROM anon, authenticated;
GRANT UPDATE (sku, size, color_name, color_hex, price_override, min_stock, is_active, updated_at)
  ON public.product_variants TO authenticated;

CREATE OR REPLACE FUNCTION public.guard_variant_stock_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF (NEW.physical_stock <> 0 OR NEW.reserved_stock <> 0)
       AND current_setting('marluz.stock_move', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'STOCK_DIRECT_WRITE: Novas variações devem iniciar com estoque 0 e registrar saldo inicial por movimentação'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF (NEW.physical_stock IS DISTINCT FROM OLD.physical_stock
        OR NEW.reserved_stock IS DISTINCT FROM OLD.reserved_stock)
       AND current_setting('marluz.stock_move', true) IS DISTINCT FROM 'on' THEN
      RAISE EXCEPTION 'STOCK_DIRECT_WRITE: Alteração direta de estoque não permitida; utilize a movimentação de estoque'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER variants_guard_stock
  BEFORE INSERT OR UPDATE ON public.product_variants
  FOR EACH ROW EXECUTE FUNCTION public.guard_variant_stock_mutation();

-- 5. Rotina interna de aplicação de movimentação (sem EXECUTE para papéis da aplicação)
CREATE OR REPLACE FUNCTION public._stock_apply(
  p_operation_id uuid,
  p_variant_id uuid,
  p_type public.stock_movement_type,
  p_quantity integer,
  p_reason text,
  p_notes text,
  p_actor uuid,
  p_reference_type text DEFAULT NULL,
  p_reference_id text DEFAULT NULL
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_fp text;
  v_existing public.stock_movements;
  v_var record;
  v_prev integer;
  v_delta integer;
  v_result integer;
  v_clean_notes text;
  v_mov public.stock_movements;
BEGIN
  IF p_operation_id IS NULL THEN
    RAISE EXCEPTION 'STOCK_INVALID_OP: Identificador de operação obrigatório' USING ERRCODE = '22023';
  END IF;
  IF p_variant_id IS NULL THEN
    RAISE EXCEPTION 'STOCK_VARIANT_NOT_FOUND: Variação não informada' USING ERRCODE = '22023';
  END IF;
  IF p_type IS NULL OR p_quantity IS NULL OR p_reason IS NULL THEN
    RAISE EXCEPTION 'STOCK_INVALID_PARAMS: Parâmetros obrigatórios ausentes' USING ERRCODE = '22023';
  END IF;

  v_clean_notes := NULLIF(btrim(COALESCE(p_notes, '')), '');

  IF p_reason IN ('other_entry', 'other_exit') AND v_clean_notes IS NULL THEN
    RAISE EXCEPTION 'STOCK_NOTES_REQUIRED: Informe uma observação para este motivo' USING ERRCODE = '22023';
  END IF;

  v_fp := md5(concat_ws('|',
    p_variant_id::text,
    p_type::text,
    p_quantity::text,
    p_reason,
    COALESCE(v_clean_notes, ''),
    COALESCE(p_reference_type, ''),
    COALESCE(p_reference_id, '')
  ));

  -- Serializa requisições simultâneas com o mesmo operation_id
  PERFORM pg_advisory_xact_lock(hashtextextended(p_operation_id::text, 0));

  SELECT * INTO v_existing
  FROM public.stock_movements
  WHERE operation_id = p_operation_id;

  IF FOUND THEN
    IF v_existing.request_fingerprint = v_fp THEN
      RETURN v_existing;
    ELSE
      RAISE EXCEPTION 'STOCK_OP_CONFLICT: Identificador de operação já utilizado com outros parâmetros'
        USING ERRCODE = '23505';
    END IF;
  END IF;

  -- Bloqueio exclusivo da linha da variante
  SELECT v.id, v.product_id, v.sku, v.size, v.color_name, v.physical_stock, v.reserved_stock, p.name AS product_name
  INTO v_var
  FROM public.product_variants v
  JOIN public.products p ON p.id = v.product_id
  WHERE v.id = p_variant_id
  FOR UPDATE OF v;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'STOCK_VARIANT_NOT_FOUND: Variação não encontrada' USING ERRCODE = 'P0002';
  END IF;

  v_prev := v_var.physical_stock;

  IF p_type = 'opening_balance' THEN
    IF p_quantity < 0 THEN
      RAISE EXCEPTION 'STOCK_INVALID_QTY: Saldo inicial deve ser maior ou igual a zero' USING ERRCODE = '22023';
    END IF;
    IF p_reason <> 'opening_balance' THEN
      RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para saldo inicial' USING ERRCODE = '22023';
    END IF;
    IF v_prev <> 0 THEN
      RAISE EXCEPTION 'STOCK_OPENING_NONZERO: Esta variação já possui estoque físico' USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.stock_movements
      WHERE variant_id = p_variant_id AND movement_type = 'opening_balance'
    ) THEN
      RAISE EXCEPTION 'STOCK_OPENING_DUPLICATE: Esta variação já possui saldo inicial registrado' USING ERRCODE = '23505';
    END IF;
    v_delta := p_quantity;
    v_result := p_quantity;

  ELSIF p_type = 'entry' THEN
    IF p_quantity <= 0 THEN
      RAISE EXCEPTION 'STOCK_INVALID_QTY: Quantidade de entrada deve ser maior que zero' USING ERRCODE = '22023';
    END IF;
    IF p_reason NOT IN ('receipt', 'customer_return', 'other_entry') THEN
      RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para entrada' USING ERRCODE = '22023';
    END IF;
    v_delta := p_quantity;
    v_result := v_prev + p_quantity;

  ELSIF p_type = 'exit' THEN
    IF p_quantity <= 0 THEN
      RAISE EXCEPTION 'STOCK_INVALID_QTY: Quantidade de saída deve ser maior que zero' USING ERRCODE = '22023';
    END IF;
    IF p_reason NOT IN ('loss', 'damage', 'sample_internal', 'other_exit') THEN
      RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para saída' USING ERRCODE = '22023';
    END IF;
    v_delta := -p_quantity;
    v_result := v_prev - p_quantity;

  ELSIF p_type = 'adjustment' THEN
    IF p_quantity < 0 THEN
      RAISE EXCEPTION 'STOCK_INVALID_QTY: Quantidade física conferida não pode ser negativa' USING ERRCODE = '22023';
    END IF;
    IF p_reason NOT IN ('physical_count', 'discrepancy_fix') THEN
      RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para ajuste' USING ERRCODE = '22023';
    END IF;
    v_delta := p_quantity - v_prev;
    IF v_delta = 0 THEN
      RAISE EXCEPTION 'STOCK_NO_CHANGE: A quantidade conferida é igual ao estoque físico atual' USING ERRCODE = '22023';
    END IF;
    v_result := p_quantity;
  END IF;

  IF v_result < 0 THEN
    RAISE EXCEPTION 'STOCK_NEGATIVE: Operação deixaria o estoque físico negativo' USING ERRCODE = 'check_violation';
  END IF;

  IF v_result < v_var.reserved_stock THEN
    RAISE EXCEPTION 'STOCK_BELOW_RESERVED: Estoque físico resultante não pode ficar abaixo da quantidade reservada (%)' , v_var.reserved_stock
      USING ERRCODE = 'check_violation';
  END IF;

  PERFORM set_config('marluz.stock_move', 'on', true);
  UPDATE public.product_variants SET physical_stock = v_result WHERE id = p_variant_id;

  INSERT INTO public.stock_movements (
    operation_id, request_fingerprint, variant_id, product_id, movement_type,
    quantity_delta, previous_stock, resulting_stock, reason, notes,
    reference_type, reference_id, sku_snapshot, product_name_snapshot,
    size_snapshot, color_snapshot, performed_by
  ) VALUES (
    p_operation_id, v_fp, v_var.id, v_var.product_id, p_type,
    v_delta, v_prev, v_result, p_reason, v_clean_notes,
    p_reference_type, p_reference_id, v_var.sku, v_var.product_name,
    v_var.size, v_var.color_name, p_actor
  )
  RETURNING * INTO v_mov;

  PERFORM set_config('marluz.stock_move', 'off', true);
  RETURN v_mov;
END;
$$;

REVOKE ALL ON FUNCTION public._stock_apply(uuid, uuid, public.stock_movement_type, integer, text, text, uuid, text, text) FROM PUBLIC, anon, authenticated;

-- 6. Função pública administrativa para registrar movimentações manuais
CREATE OR REPLACE FUNCTION public.admin_stock_move(
  p_operation_id uuid,
  p_variant_id uuid,
  p_type public.stock_movement_type,
  p_quantity integer,
  p_reason text,
  p_notes text DEFAULT NULL
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501';
  END IF;

  IF p_type = 'opening_balance' THEN
    RAISE EXCEPTION 'STOCK_OPENING_RESTRICTED: Saldo inicial só pode ser registrado na criação da variação' USING ERRCODE = '22023';
  END IF;

  RETURN public._stock_apply(
    p_operation_id, p_variant_id, p_type, p_quantity, p_reason, p_notes, v_uid, 'manual', NULL
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_stock_move(uuid, uuid, public.stock_movement_type, integer, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_stock_move(uuid, uuid, public.stock_movement_type, integer, text, text) TO authenticated, service_role;

-- 7. Helper para saldo inicial de variante recém-criada dentro de admin_save_product
CREATE OR REPLACE FUNCTION public._stock_record_opening(
  p_variant_id uuid,
  p_initial_stock integer,
  p_product_id uuid
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501';
  END IF;

  RETURN public._stock_apply(
    gen_random_uuid(),
    p_variant_id,
    'opening_balance'::public.stock_movement_type,
    COALESCE(p_initial_stock, 0),
    'opening_balance',
    'Saldo inicial no cadastro',
    v_uid,
    'product_creation',
    p_product_id::text
  );
END;
$$;

REVOKE ALL ON FUNCTION public._stock_record_opening(uuid, integer, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public._stock_record_opening(uuid, integer, uuid) TO authenticated, service_role;

-- 8. Helper para exibir nomes/e-mails dos responsáveis no histórico (restrito a admins)
CREATE OR REPLACE FUNCTION public.admin_list_actors(_ids uuid[])
RETURNS TABLE (user_id uuid, label text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT
    u.id AS user_id,
    COALESCE(NULLIF(btrim(ap.display_name), ''), u.email, u.id::text) AS label
  FROM auth.users u
  LEFT JOIN public.admin_profiles ap ON ap.user_id = u.id
  WHERE _ids IS NULL OR u.id = ANY(_ids);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_actors(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_actors(uuid[]) TO authenticated, service_role;

-- 9. Atualizar admin_save_product: nunca altera physical_stock de variantes existentes;
--    novas variantes iniciam com 0 e registram opening_balance na mesma transação.
CREATE OR REPLACE FUNCTION public.admin_save_product(payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  pid uuid;
  v jsonb;
  img jsonb;
  keep_ids uuid[] := '{}';
  vid uuid;
  img_ids uuid[] := '{}';
  iid uuid;
  v_init int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501';
  END IF;

  pid := NULLIF(payload->>'id', '')::uuid;
  IF pid IS NULL OR NOT EXISTS (SELECT 1 FROM public.products WHERE id = pid) THEN
    INSERT INTO public.products (id, name, slug, sku_base, description, category_id, brand, regular_price, sale_price, track_inventory, default_min_stock, status, featured)
    VALUES (
      COALESCE(pid, gen_random_uuid()),
      payload->>'name',
      payload->>'slug',
      NULLIF(payload->>'sku_base', ''),
      COALESCE(payload->>'description', ''),
      (payload->>'category_id')::uuid,
      NULLIF(payload->>'brand', ''),
      (payload->>'regular_price')::numeric,
      NULLIF(payload->>'sale_price', '')::numeric,
      COALESCE((payload->>'track_inventory')::boolean, true),
      COALESCE((payload->>'default_min_stock')::int, 0),
      COALESCE(payload->>'status', 'draft')::public.product_status,
      COALESCE((payload->>'featured')::boolean, false)
    )
    RETURNING id INTO pid;
  ELSE
    UPDATE public.products SET
      name = payload->>'name',
      slug = payload->>'slug',
      sku_base = NULLIF(payload->>'sku_base', ''),
      description = COALESCE(payload->>'description', ''),
      category_id = (payload->>'category_id')::uuid,
      brand = NULLIF(payload->>'brand', ''),
      regular_price = (payload->>'regular_price')::numeric,
      sale_price = NULLIF(payload->>'sale_price', '')::numeric,
      track_inventory = COALESCE((payload->>'track_inventory')::boolean, true),
      default_min_stock = COALESCE((payload->>'default_min_stock')::int, 0),
      status = COALESCE(payload->>'status', 'draft')::public.product_status,
      featured = COALESCE((payload->>'featured')::boolean, false)
    WHERE id = pid;
    IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado'; END IF;
  END IF;

  FOR v IN SELECT * FROM jsonb_array_elements(COALESCE(payload->'variants', '[]'::jsonb)) LOOP
    vid := NULLIF(v->>'id', '')::uuid;
    IF vid IS NOT NULL AND EXISTS (SELECT 1 FROM public.product_variants WHERE id = vid AND product_id = pid) THEN
      -- Variantes existentes: physical_stock e reserved_stock nunca são alterados aqui.
      UPDATE public.product_variants SET
        sku = v->>'sku',
        size = NULLIF(v->>'size', ''),
        color_name = NULLIF(v->>'color_name', ''),
        color_hex = NULLIF(v->>'color_hex', ''),
        price_override = NULLIF(v->>'price_override', '')::numeric,
        min_stock = NULLIF(v->>'min_stock', '')::int,
        is_active = COALESCE((v->>'is_active')::boolean, true)
      WHERE id = vid;
    ELSE
      -- Novas variantes: nascem com 0 e registram opening_balance na mesma transação.
      INSERT INTO public.product_variants (product_id, sku, size, color_name, color_hex, price_override, physical_stock, reserved_stock, min_stock, is_active)
      VALUES (
        pid,
        v->>'sku',
        NULLIF(v->>'size', ''),
        NULLIF(v->>'color_name', ''),
        NULLIF(v->>'color_hex', ''),
        NULLIF(v->>'price_override', '')::numeric,
        0,
        0,
        NULLIF(v->>'min_stock', '')::int,
        COALESCE((v->>'is_active')::boolean, true)
      )
      RETURNING id INTO vid;

      v_init := COALESCE(NULLIF(v->>'initial_stock', '')::int, 0);
      PERFORM public._stock_record_opening(vid, v_init, pid);
    END IF;
    keep_ids := keep_ids || vid;
  END LOOP;

  UPDATE public.product_variants SET is_active = false WHERE product_id = pid AND NOT (id = ANY(keep_ids));

  UPDATE public.product_images SET is_primary = false WHERE product_id = pid;
  FOR img IN SELECT * FROM jsonb_array_elements(COALESCE(payload->'images', '[]'::jsonb)) LOOP
    iid := NULLIF(img->>'id', '')::uuid;
    IF iid IS NOT NULL AND EXISTS (SELECT 1 FROM public.product_images WHERE id = iid AND product_id = pid) THEN
      UPDATE public.product_images SET
        alt_text = COALESCE(img->>'alt_text', ''),
        display_order = COALESCE((img->>'display_order')::int, 0),
        is_primary = COALESCE((img->>'is_primary')::boolean, false),
        variant_id = NULLIF(img->>'variant_id', '')::uuid
      WHERE id = iid;
    ELSE
      INSERT INTO public.product_images (product_id, storage_path, alt_text, display_order, is_primary, variant_id)
      VALUES (
        pid,
        img->>'storage_path',
        COALESCE(img->>'alt_text', ''),
        COALESCE((img->>'display_order')::int, 0),
        COALESCE((img->>'is_primary')::boolean, false),
        NULLIF(img->>'variant_id', '')::uuid
      )
      RETURNING id INTO iid;
    END IF;
    img_ids := img_ids || iid;
  END LOOP;
  DELETE FROM public.product_images WHERE product_id = pid AND NOT (id = ANY(img_ids));

  RETURN pid;
END;
$function$;

-- 10. Implantação idempotente dos saldos iniciais existentes com lock e conferência automática
DO $$
DECLARE
  v_before_count int;
  v_before_physical bigint;
  v_before_reserved bigint;
  v_after_count int;
  v_after_physical bigint;
  v_after_reserved bigint;
  v_mismatch int;
BEGIN
  LOCK TABLE public.product_variants IN SHARE ROW EXCLUSIVE MODE;

  SELECT count(*), COALESCE(sum(physical_stock), 0), COALESCE(sum(reserved_stock), 0)
    INTO v_before_count, v_before_physical, v_before_reserved
  FROM public.product_variants;

  INSERT INTO public.stock_movements (
    operation_id, request_fingerprint, variant_id, product_id, movement_type,
    quantity_delta, previous_stock, resulting_stock, reason, notes,
    reference_type, reference_id, sku_snapshot, product_name_snapshot,
    size_snapshot, color_snapshot, performed_by
  )
  SELECT
    v.id,
    md5(concat_ws('|', v.id::text, 'opening_balance', v.physical_stock::text, 'opening_balance', 'Saldo inicial de implantação', 'migration', 'stage3')),
    v.id,
    v.product_id,
    'opening_balance'::public.stock_movement_type,
    v.physical_stock,
    0,
    v.physical_stock,
    'opening_balance',
    'Saldo inicial de implantação',
    'migration',
    'stage3',
    v.sku,
    p.name,
    v.size,
    v.color_name,
    NULL
  FROM public.product_variants v
  JOIN public.products p ON p.id = v.product_id
  WHERE NOT EXISTS (
    SELECT 1 FROM public.stock_movements sm
    WHERE sm.variant_id = v.id AND sm.movement_type = 'opening_balance'
  )
  ON CONFLICT (operation_id) DO NOTHING;

  SELECT count(*), COALESCE(sum(physical_stock), 0), COALESCE(sum(reserved_stock), 0)
    INTO v_after_count, v_after_physical, v_after_reserved
  FROM public.product_variants;

  IF v_after_count <> v_before_count
     OR v_after_physical <> v_before_physical
     OR v_after_reserved <> v_before_reserved THEN
    RAISE EXCEPTION 'Divergência nos totais após implantação de saldos';
  END IF;

  SELECT count(*) INTO v_mismatch
  FROM public.product_variants v
  LEFT JOIN (
    SELECT variant_id, COALESCE(sum(quantity_delta), 0) AS total_delta
    FROM public.stock_movements
    GROUP BY variant_id
  ) m ON m.variant_id = v.id
  WHERE COALESCE(m.total_delta, 0) <> v.physical_stock;

  IF v_mismatch > 0 THEN
    RAISE EXCEPTION 'Divergência entre soma de movimentações e estoque físico em % variante(s)', v_mismatch;
  END IF;
END $$;
