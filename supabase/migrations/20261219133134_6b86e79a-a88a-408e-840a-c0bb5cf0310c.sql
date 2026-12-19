CREATE OR REPLACE FUNCTION public._stock_apply(
  p_operation_id uuid,
  p_variant_id uuid,
  p_type public.stock_movement_type,
  p_quantity integer,
  p_reason text,
  p_notes text,
  p_actor uuid,
  p_reference_type text DEFAULT NULL::text,
  p_reference_id text DEFAULT NULL::text
)
RETURNS public.stock_movements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_fp text;
  v_existing public.stock_movements;
  v_var record;
  v_prev integer;
  v_prev_reserved integer;
  v_delta integer;
  v_reserved_delta integer := 0;
  v_result integer;
  v_reserved_result integer;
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

  v_fp := md5(concat_ws('|', p_variant_id::text, p_type::text, p_quantity::text, p_reason,
    COALESCE(v_clean_notes, ''), COALESCE(p_reference_type, ''), COALESCE(p_reference_id, '')));

  PERFORM pg_advisory_xact_lock(hashtextextended(p_operation_id::text, 0));
  SELECT * INTO v_existing FROM public.stock_movements WHERE operation_id = p_operation_id;
  IF FOUND THEN
    IF v_existing.request_fingerprint = v_fp THEN
      RETURN v_existing;
    END IF;
    RAISE EXCEPTION 'STOCK_OP_CONFLICT: Identificador de operação já utilizado com outros parâmetros' USING ERRCODE = '23505';
  END IF;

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
  v_prev_reserved := v_var.reserved_stock;
  v_reserved_result := v_prev_reserved;

  IF p_type = 'opening_balance' THEN
    IF p_quantity < 0 THEN RAISE EXCEPTION 'STOCK_INVALID_QTY: Saldo inicial deve ser maior ou igual a zero' USING ERRCODE = '22023'; END IF;
    IF p_reason <> 'opening_balance' THEN RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para saldo inicial' USING ERRCODE = '22023'; END IF;
    IF v_prev <> 0 THEN RAISE EXCEPTION 'STOCK_OPENING_NONZERO: Esta variação já possui estoque físico' USING ERRCODE = 'check_violation'; END IF;
    IF EXISTS (SELECT 1 FROM public.stock_movements WHERE variant_id = p_variant_id AND movement_type = 'opening_balance') THEN
      RAISE EXCEPTION 'STOCK_OPENING_DUPLICATE: Esta variação já possui saldo inicial registrado' USING ERRCODE = '23505';
    END IF;
    v_delta := p_quantity;
    v_result := p_quantity;
  ELSIF p_type = 'entry' THEN
    IF p_quantity <= 0 THEN RAISE EXCEPTION 'STOCK_INVALID_QTY: Quantidade de entrada deve ser maior que zero' USING ERRCODE = '22023'; END IF;
    IF p_reason NOT IN ('receipt', 'customer_return', 'other_entry') THEN RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para entrada' USING ERRCODE = '22023'; END IF;
    v_delta := p_quantity;
    v_result := v_prev + p_quantity;
  ELSIF p_type = 'exit' THEN
    IF p_quantity <= 0 THEN RAISE EXCEPTION 'STOCK_INVALID_QTY: Quantidade de saída deve ser maior que zero' USING ERRCODE = '22023'; END IF;
    IF p_reason NOT IN ('loss', 'damage', 'sample_internal', 'other_exit') THEN RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para saída' USING ERRCODE = '22023'; END IF;
    v_delta := -p_quantity;
    v_result := v_prev - p_quantity;
  ELSIF p_type = 'adjustment' THEN
    IF p_quantity < 0 THEN RAISE EXCEPTION 'STOCK_INVALID_QTY: Quantidade física conferida não pode ser negativa' USING ERRCODE = '22023'; END IF;
    IF p_reason NOT IN ('physical_count', 'discrepancy_fix') THEN RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para ajuste' USING ERRCODE = '22023'; END IF;
    v_delta := p_quantity - v_prev;
    IF v_delta = 0 THEN RAISE EXCEPTION 'STOCK_NO_CHANGE: A quantidade conferida é igual ao estoque físico atual' USING ERRCODE = '22023'; END IF;
    v_result := p_quantity;
  ELSIF p_type = 'reservation' THEN
    IF p_quantity <= 0 THEN RAISE EXCEPTION 'STOCK_INVALID_QTY: Quantidade reservada deve ser maior que zero' USING ERRCODE = '22023'; END IF;
    IF p_reason <> 'order_reservation' THEN RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para reserva' USING ERRCODE = '22023'; END IF;
    v_delta := 0;
    v_result := v_prev;
    v_reserved_delta := p_quantity;
    v_reserved_result := v_prev_reserved + p_quantity;
  ELSIF p_type = 'reservation_release' THEN
    IF p_quantity <= 0 THEN RAISE EXCEPTION 'STOCK_INVALID_QTY: Quantidade liberada deve ser maior que zero' USING ERRCODE = '22023'; END IF;
    IF p_reason NOT IN ('order_cancel', 'order_expiry', 'order_review_release') THEN RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para liberação' USING ERRCODE = '22023'; END IF;
    v_delta := 0;
    v_result := v_prev;
    v_reserved_delta := -p_quantity;
    v_reserved_result := v_prev_reserved - p_quantity;
  ELSIF p_type = 'sale' THEN
    IF p_quantity <= 0 THEN RAISE EXCEPTION 'STOCK_INVALID_QTY: Quantidade vendida deve ser maior que zero' USING ERRCODE = '22023'; END IF;
    IF p_reason <> 'order_sale' THEN RAISE EXCEPTION 'STOCK_INVALID_REASON: Motivo inválido para venda' USING ERRCODE = '22023'; END IF;
    v_delta := -p_quantity;
    v_result := v_prev - p_quantity;
    v_reserved_delta := -p_quantity;
    v_reserved_result := v_prev_reserved - p_quantity;
  ELSE
    RAISE EXCEPTION 'STOCK_INVALID_PARAMS: Tipo de movimentação inválido' USING ERRCODE = '22023';
  END IF;

  IF v_result < 0 THEN RAISE EXCEPTION 'STOCK_NEGATIVE: Operação deixaria o estoque físico negativo' USING ERRCODE = 'check_violation'; END IF;
  IF v_reserved_result < 0 THEN RAISE EXCEPTION 'STOCK_RESERVED_NEGATIVE: Operação deixaria o estoque reservado negativo' USING ERRCODE = 'check_violation'; END IF;
  IF v_result < v_reserved_result THEN
    RAISE EXCEPTION 'STOCK_BELOW_RESERVED: Estoque físico resultante não pode ficar abaixo da quantidade reservada (%)', v_reserved_result USING ERRCODE = 'check_violation';
  END IF;

  PERFORM set_config('marluz.stock_move', 'on', true);
  UPDATE public.product_variants SET physical_stock = v_result, reserved_stock = v_reserved_result WHERE id = p_variant_id;

  INSERT INTO public.stock_movements (
    operation_id, request_fingerprint, variant_id, product_id, movement_type,
    quantity_delta, reserved_delta, previous_stock, resulting_stock,
    previous_reserved, resulting_reserved, reason, notes,
    reference_type, reference_id, sku_snapshot, product_name_snapshot,
    size_snapshot, color_snapshot, performed_by
  ) VALUES (
    p_operation_id, v_fp, v_var.id, v_var.product_id, p_type,
    v_delta, v_reserved_delta, v_prev, v_result,
    v_prev_reserved, v_reserved_result, p_reason, v_clean_notes,
    p_reference_type, p_reference_id, v_var.sku, v_var.product_name,
    v_var.size, v_var.color_name, p_actor
  ) RETURNING * INTO v_mov;

  PERFORM set_config('marluz.stock_move', 'off', true);
  RETURN v_mov;
END;
$function$;
REVOKE ALL ON FUNCTION public._stock_apply(uuid, uuid, public.stock_movement_type, integer, text, text, uuid, text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_stock_move(
  p_operation_id uuid, p_variant_id uuid, p_type public.stock_movement_type,
  p_quantity integer, p_reason text, p_notes text DEFAULT NULL::text
) RETURNS public.stock_movements
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_uid uuid;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501';
  END IF;
  IF p_type = 'opening_balance' THEN
    RAISE EXCEPTION 'STOCK_OPENING_RESTRICTED: Saldo inicial só pode ser registrado na criação da variação' USING ERRCODE = '22023';
  END IF;
  IF p_type NOT IN ('entry', 'exit', 'adjustment') THEN
    RAISE EXCEPTION 'STOCK_ORDER_TYPE_RESTRICTED: Movimentos de pedido só podem ser criados pelas rotinas de pedido' USING ERRCODE = '22023';
  END IF;
  RETURN public._stock_apply(p_operation_id, p_variant_id, p_type, p_quantity, p_reason, p_notes, v_uid, 'manual', NULL);
END;
$function$;

ALTER TABLE public.stock_movements ALTER COLUMN previous_reserved DROP DEFAULT;
ALTER TABLE public.stock_movements ALTER COLUMN resulting_reserved DROP DEFAULT;

CREATE FUNCTION public._order_effect_operation_id(p_order_id uuid, p_variant_id uuid, p_effect text)
RETURNS uuid LANGUAGE sql IMMUTABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  SELECT extensions.uuid_generate_v5(extensions.uuid_ns_url(),
    'marluz-order|' || p_order_id::text || '|' || COALESCE(p_variant_id::text, '') || '|' || p_effect);
$function$;

CREATE FUNCTION public._order_insert_core(
  p_environment public.order_environment, p_payload jsonb, p_operation_id uuid, p_actor uuid
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  v_fp text;
  v_existing public.orders;
  v_settings public.commerce_settings;
  v_line jsonb;
  v_prepared jsonb := '[]'::jsonb;
  v_variant_id uuid;
  v_quantity integer;
  v_var record;
  v_price numeric;
  v_unit integer;
  v_price_source text;
  v_subtotal bigint := 0;
  v_line_count integer;
  v_distinct_count integer;
  v_customer_id uuid;
  v_order_id uuid := gen_random_uuid();
  v_code text;
  v_bytes bytea;
  v_index integer;
  v_expires timestamptz;
  v_item jsonb;
BEGIN
  IF p_operation_id IS NULL THEN RAISE EXCEPTION 'ORDER_INVALID_OP: Identificador de operação obrigatório' USING ERRCODE = '22023'; END IF;
  IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN RAISE EXCEPTION 'ORDER_INVALID_PAYLOAD: Dados do pedido inválidos' USING ERRCODE = '22023'; END IF;
  IF jsonb_typeof(p_payload->'lines') <> 'array' THEN RAISE EXCEPTION 'ORDER_INVALID_LINES: Itens do pedido ausentes' USING ERRCODE = '22023'; END IF;

  v_fp := md5(p_environment::text || '|' || p_payload::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_operation_id::text, 2));
  SELECT * INTO v_existing FROM public.orders WHERE operation_id = p_operation_id;
  IF FOUND THEN
    IF v_existing.environment = p_environment AND v_existing.request_fingerprint = v_fp THEN RETURN v_existing.id; END IF;
    RAISE EXCEPTION 'ORDER_OP_CONFLICT: Identificador de operação já utilizado com outros dados' USING ERRCODE = '23505';
  END IF;

  SELECT count(*), count(DISTINCT value->>'variant_id') INTO v_line_count, v_distinct_count
  FROM jsonb_array_elements(p_payload->'lines');
  IF v_line_count < 1 OR v_line_count > 30 OR v_line_count <> v_distinct_count THEN
    RAISE EXCEPTION 'ORDER_INVALID_LINES: Informe de 1 a 30 variações, sem repetição' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_settings FROM public.commerce_settings WHERE id = true FOR SHARE;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p_payload->'lines') AS j(value) ORDER BY value->>'variant_id'
  LOOP
    IF COALESCE(v_line->>'variant_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
      RAISE EXCEPTION 'ORDER_VARIANT_NOT_FOUND: Variação inválida' USING ERRCODE = '22023';
    END IF;
    v_variant_id := (v_line->>'variant_id')::uuid;
    IF COALESCE(v_line->>'quantity', '') !~ '^[0-9]+$' THEN
      RAISE EXCEPTION 'ORDER_INVALID_QTY: Quantidade deve ser um número inteiro' USING ERRCODE = '22023';
    END IF;
    v_quantity := (v_line->>'quantity')::integer;
    IF v_quantity < 1 OR v_quantity > 20 THEN RAISE EXCEPTION 'ORDER_INVALID_QTY: Quantidade deve ficar entre 1 e 20' USING ERRCODE = '22023'; END IF;

    SELECT v.id, v.product_id, v.sku, v.size, v.color_name, v.price_override,
      v.physical_stock, v.reserved_stock, v.is_active,
      p.name AS product_name, p.regular_price, p.sale_price, p.status AS product_status, p.is_test,
      c.is_active AS category_active
    INTO v_var
    FROM public.product_variants v
    JOIN public.products p ON p.id = v.product_id
    JOIN public.categories c ON c.id = p.category_id
    WHERE v.id = v_variant_id
    FOR UPDATE OF v;
    IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_VARIANT_NOT_FOUND: Variação não encontrada' USING ERRCODE = 'P0002'; END IF;
    IF NOT v_var.is_active THEN RAISE EXCEPTION 'ORDER_VARIANT_INACTIVE: Variação desativada' USING ERRCODE = 'check_violation'; END IF;

    IF p_environment = 'test' THEN
      IF NOT v_var.is_test OR v_var.product_status <> 'draft' THEN
        RAISE EXCEPTION 'ORDER_PRODUCT_NOT_TEST: Pedidos de teste aceitam somente produtos dedicados em rascunho' USING ERRCODE = 'check_violation';
      END IF;
    ELSE
      IF v_var.is_test OR v_var.product_status <> 'active' OR NOT v_var.category_active THEN
        RAISE EXCEPTION 'ORDER_PRODUCT_UNAVAILABLE: Produto não publicado para venda' USING ERRCODE = 'check_violation';
      END IF;
    END IF;

    IF v_var.price_override IS NOT NULL AND v_var.price_override > 0 THEN
      v_price := v_var.price_override; v_price_source := 'variant';
    ELSIF v_var.sale_price IS NOT NULL AND v_var.sale_price > 0 AND v_var.sale_price < v_var.regular_price THEN
      v_price := v_var.sale_price; v_price_source := 'sale';
    ELSE
      v_price := v_var.regular_price; v_price_source := 'regular';
    END IF;
    IF v_price IS NULL OR v_price <= 0 OR round(v_price * 100) > 2000000000 THEN
      RAISE EXCEPTION 'ORDER_INVALID_PRICE: Preço inválido para a variação' USING ERRCODE = 'check_violation';
    END IF;
    v_unit := round(v_price * 100)::integer;
    IF v_var.physical_stock - v_var.reserved_stock < v_quantity THEN
      RAISE EXCEPTION 'ORDER_INSUFFICIENT_STOCK: Estoque disponível insuficiente' USING ERRCODE = 'check_violation';
    END IF;

    v_subtotal := v_subtotal + (v_unit::bigint * v_quantity);
    IF v_subtotal > 2000000000 THEN RAISE EXCEPTION 'ORDER_INVALID_TOTAL: Total do pedido excede o limite' USING ERRCODE = 'check_violation'; END IF;
    v_prepared := v_prepared || jsonb_build_array(jsonb_build_object(
      'variant_id', v_var.id, 'product_id', v_var.product_id,
      'product_name', v_var.product_name, 'sku', v_var.sku,
      'size', v_var.size, 'color', v_var.color_name,
      'unit_price_cents', v_unit, 'price_source', v_price_source,
      'quantity', v_quantity, 'line_total_cents', v_unit * v_quantity
    ));
  END LOOP;

  IF length(btrim(COALESCE(p_payload->'customer'->>'full_name', ''))) < 3 OR position('@' IN COALESCE(p_payload->'customer'->>'email', '')) <= 1 THEN
    RAISE EXCEPTION 'ORDER_INVALID_CUSTOMER: Nome e e-mail válidos são obrigatórios' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.customers (full_name, email, phone, environment)
  VALUES (btrim(p_payload->'customer'->>'full_name'), lower(btrim(p_payload->'customer'->>'email')),
    NULLIF(btrim(COALESCE(p_payload->'customer'->>'phone', '')), ''), p_environment)
  RETURNING id INTO v_customer_id;

  LOOP
    v_code := '';
    v_bytes := extensions.gen_random_bytes(12);
    FOR v_index IN 0..11 LOOP
      v_code := v_code || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(v_bytes, v_index) % 32), 1);
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.orders WHERE public_code = v_code);
  END LOOP;

  v_expires := now() + make_interval(mins => v_settings.reservation_minutes);
  INSERT INTO public.orders (
    id, public_code, customer_id, environment, status, payment_status,
    subtotal_cents, shipping_cents, discount_cents, total_cents, currency,
    reservation_expires_at, operation_id, request_fingerprint, created_by
  ) VALUES (
    v_order_id, v_code, v_customer_id, p_environment, 'pending_payment', 'not_started',
    v_subtotal::integer, NULL, 0, NULL, 'BRL', v_expires, p_operation_id, v_fp, p_actor
  );

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_prepared) AS j(value) ORDER BY value->>'variant_id'
  LOOP
    INSERT INTO public.order_items (
      order_id, product_id, variant_id, product_name_snapshot, sku_snapshot,
      size_snapshot, color_snapshot, unit_price_cents, price_source, quantity, line_total_cents
    ) VALUES (
      v_order_id, (v_item->>'product_id')::uuid, (v_item->>'variant_id')::uuid,
      v_item->>'product_name', v_item->>'sku', v_item->>'size', v_item->>'color',
      (v_item->>'unit_price_cents')::integer, v_item->>'price_source',
      (v_item->>'quantity')::integer, (v_item->>'line_total_cents')::integer
    );
    INSERT INTO public.stock_reservations (order_id, variant_id, quantity, status, expires_at)
    VALUES (v_order_id, (v_item->>'variant_id')::uuid, (v_item->>'quantity')::integer, 'active', v_expires);
    PERFORM public._stock_apply(
      public._order_effect_operation_id(v_order_id, (v_item->>'variant_id')::uuid, 'reservation'),
      (v_item->>'variant_id')::uuid, 'reservation', (v_item->>'quantity')::integer,
      'order_reservation', 'Reserva de pedido de homologação', p_actor, 'order', v_order_id::text
    );
  END LOOP;

  INSERT INTO public.order_status_history (
    order_id, from_status, to_status, from_payment_status, to_payment_status,
    actor_type, actor_id, reason, notes, operation_id
  ) VALUES (
    v_order_id, NULL, 'pending_payment', NULL, 'not_started',
    'admin', p_actor, 'order_created', 'Pedido de homologação criado', p_operation_id
  );
  RETURN v_order_id;
END;
$function$;

CREATE FUNCTION public._order_create_test(p_payload jsonb, p_operation_id uuid, p_actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  IF p_actor IS NULL OR NOT public.has_role(p_actor, 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501';
  END IF;
  IF NOT COALESCE((SELECT test_orders_enabled FROM public.commerce_settings WHERE id = true), false) THEN
    RAISE EXCEPTION 'ORDER_TEST_DISABLED: O modo de homologação está desabilitado' USING ERRCODE = '42501';
  END IF;
  RETURN public._order_insert_core('test', p_payload, p_operation_id, p_actor);
END;
$function$;

CREATE FUNCTION public._order_create_production(p_payload jsonb, p_operation_id uuid, p_actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  RAISE EXCEPTION 'ORDER_PRODUCTION_DISABLED: Pedidos comerciais não estão habilitados nesta subetapa' USING ERRCODE = '42501';
END;
$function$;

CREATE FUNCTION public._order_transition(
  p_order_id uuid, p_to_status public.order_status, p_actor_type public.order_actor_type,
  p_actor_id uuid, p_reason text, p_notes text, p_operation_id uuid,
  p_expected_environment public.order_environment DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  v_order public.orders;
  v_history public.order_status_history;
  v_rule public.order_status_transitions;
  v_reservation public.stock_reservations;
  v_release_reason text;
  v_release_status public.stock_reservation_status;
  v_active_count integer;
  v_settings public.commerce_settings;
  v_deadline timestamptz;
BEGIN
  IF p_order_id IS NULL OR p_operation_id IS NULL THEN RAISE EXCEPTION 'ORDER_INVALID_OP: Pedido e operação são obrigatórios' USING ERRCODE = '22023'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_order_id::text, 3));
  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND: Pedido não encontrado' USING ERRCODE = 'P0002'; END IF;
  IF p_expected_environment IS NOT NULL AND v_order.environment <> p_expected_environment THEN
    RAISE EXCEPTION 'ORDER_ENVIRONMENT_MISMATCH: A operação não corresponde ao ambiente do pedido' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_history FROM public.order_status_history WHERE order_id = p_order_id AND operation_id = p_operation_id;
  IF FOUND THEN
    IF v_history.to_status = p_to_status AND v_history.actor_type = p_actor_type AND v_history.reason IS NOT DISTINCT FROM p_reason THEN
      RETURN p_order_id;
    END IF;
    RAISE EXCEPTION 'ORDER_OP_CONFLICT: Identificador de operação já utilizado com outros dados' USING ERRCODE = '23505';
  END IF;

  IF p_actor_type = 'admin' AND v_order.status = 'pending_payment'
     AND v_order.reservation_expires_at IS NOT NULL AND v_order.reservation_expires_at <= now()
     AND p_to_status <> 'expired' THEN
    PERFORM public._order_transition(p_order_id, 'expired', 'system', NULL, 'order_expiry',
      'Reserva vencida verificada antes da ação', public._order_effect_operation_id(p_order_id, NULL, 'lazy-expiry'), v_order.environment);
    RAISE EXCEPTION 'ORDER_EXPIRED: A reserva venceu e o pedido foi expirado' USING ERRCODE = 'check_violation';
  ELSIF p_actor_type = 'admin' AND v_order.status = 'needs_review'
     AND v_order.review_deadline_at IS NOT NULL AND v_order.review_deadline_at <= now() THEN
    PERFORM public._order_transition(p_order_id, 'canceled', 'system', NULL, 'order_review_release',
      'Revisão vencida verificada antes da ação', public._order_effect_operation_id(p_order_id, NULL, 'lazy-review-expiry'), v_order.environment);
    RAISE EXCEPTION 'ORDER_REVIEW_EXPIRED: A revisão venceu e o pedido foi cancelado' USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_rule FROM public.order_status_transitions
  WHERE from_status = v_order.status AND to_status = p_to_status
    AND from_payment_status = v_order.payment_status AND actor_type = p_actor_type AND is_active
  ORDER BY created_at LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_INVALID_TRANSITION: Transição não permitida para o estado atual' USING ERRCODE = 'check_violation'; END IF;

  IF v_rule.stock_effect LIKE 'release_%' THEN
    SELECT count(*) INTO v_active_count FROM public.stock_reservations WHERE order_id = p_order_id AND status = 'active';
    IF v_active_count < 1 THEN RAISE EXCEPTION 'ORDER_RESERVATION_INTEGRITY: Pedido sem reserva ativa para liberação' USING ERRCODE = 'check_violation'; END IF;
    v_release_reason := CASE v_rule.stock_effect
      WHEN 'release_cancel' THEN 'order_cancel' WHEN 'release_expiry' THEN 'order_expiry' ELSE 'order_review_release' END;
    v_release_status := CASE WHEN v_rule.stock_effect = 'release_expiry' THEN 'expired'::public.stock_reservation_status ELSE 'released'::public.stock_reservation_status END;
    FOR v_reservation IN SELECT * FROM public.stock_reservations WHERE order_id = p_order_id AND status = 'active' ORDER BY variant_id
    LOOP
      PERFORM public._stock_apply(
        public._order_effect_operation_id(p_order_id, v_reservation.variant_id, v_release_reason),
        v_reservation.variant_id, 'reservation_release', v_reservation.quantity,
        v_release_reason, COALESCE(p_notes, 'Liberação de reserva de homologação'), p_actor_id, 'order', p_order_id::text
      );
      UPDATE public.stock_reservations SET status = v_release_status WHERE id = v_reservation.id;
    END LOOP;
    UPDATE public.orders SET status = p_to_status, payment_status = v_rule.to_payment_status,
      reservation_expires_at = NULL, review_deadline_at = NULL WHERE id = p_order_id;
  ELSIF p_to_status = 'needs_review' THEN
    SELECT * INTO v_settings FROM public.commerce_settings WHERE id = true;
    v_deadline := now() + make_interval(hours => v_settings.review_hold_hours);
    UPDATE public.orders SET status = p_to_status, payment_status = v_rule.to_payment_status,
      reservation_expires_at = NULL, review_deadline_at = v_deadline WHERE id = p_order_id;
    UPDATE public.stock_reservations SET expires_at = v_deadline WHERE order_id = p_order_id AND status = 'active';
  ELSIF v_order.status = 'needs_review' AND p_to_status = 'pending_payment' THEN
    SELECT * INTO v_settings FROM public.commerce_settings WHERE id = true;
    v_deadline := now() + make_interval(mins => v_settings.reservation_minutes);
    UPDATE public.orders SET status = p_to_status, payment_status = v_rule.to_payment_status,
      reservation_expires_at = v_deadline, review_deadline_at = NULL WHERE id = p_order_id;
    UPDATE public.stock_reservations SET expires_at = v_deadline WHERE order_id = p_order_id AND status = 'active';
  ELSE
    UPDATE public.orders SET status = p_to_status, payment_status = v_rule.to_payment_status WHERE id = p_order_id;
  END IF;

  INSERT INTO public.order_status_history (
    order_id, from_status, to_status, from_payment_status, to_payment_status,
    actor_type, actor_id, reason, notes, operation_id
  ) VALUES (
    p_order_id, v_order.status, p_to_status, v_order.payment_status, v_rule.to_payment_status,
    p_actor_type, p_actor_id, p_reason, NULLIF(btrim(COALESCE(p_notes, '')), ''), p_operation_id
  );
  RETURN p_order_id;
END;
$function$;

CREATE FUNCTION public._order_cancel(p_order_id uuid, p_operation_id uuid, p_actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  IF p_actor IS NULL OR NOT public.has_role(p_actor, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501'; END IF;
  RETURN public._order_transition(p_order_id, 'canceled', 'admin', p_actor, 'order_cancel', 'Cancelamento administrativo de homologação', p_operation_id, 'test');
END;
$function$;
CREATE FUNCTION public._order_flag_review(p_order_id uuid, p_operation_id uuid, p_actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  IF p_actor IS NULL OR NOT public.has_role(p_actor, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501'; END IF;
  RETURN public._order_transition(p_order_id, 'needs_review', 'admin', p_actor, 'order_review', 'Pedido enviado para revisão', p_operation_id, 'test');
END;
$function$;
CREATE FUNCTION public._order_resolve_review(p_order_id uuid, p_operation_id uuid, p_actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  IF p_actor IS NULL OR NOT public.has_role(p_actor, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501'; END IF;
  RETURN public._order_transition(p_order_id, 'pending_payment', 'admin', p_actor, 'order_review_resolved', 'Revisão resolvida; reserva renovada', p_operation_id, 'test');
END;
$function$;
CREATE FUNCTION public._order_expire(p_order_id uuid, p_operation_id uuid, p_environment public.order_environment)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  RETURN public._order_transition(p_order_id, 'expired', 'system', NULL, 'order_expiry', 'Reserva vencida', p_operation_id, p_environment);
END;
$function$;

CREATE FUNCTION public._order_confirm_sale(p_order_id uuid, p_operation_id uuid, p_actor uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  RAISE EXCEPTION 'ORDER_SALE_DISABLED: Confirmação de venda depende das integrações de frete e pagamento' USING ERRCODE = '42501';
END;
$function$;

CREATE FUNCTION public._expire_due_orders_core(p_limit integer, p_environment public.order_environment DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  v_limit integer := LEAST(200, GREATEST(1, COALESCE(p_limit, 200)));
  v_run_id uuid;
  v_due record;
  v_processed integer := 0;
  v_failed integer := 0;
  v_errors text := '';
BEGIN
  INSERT INTO public.order_job_runs (started_at) VALUES (now()) RETURNING id INTO v_run_id;
  FOR v_due IN
    SELECT id, environment, status FROM public.orders
    WHERE (p_environment IS NULL OR environment = p_environment)
      AND ((status = 'pending_payment' AND reservation_expires_at IS NOT NULL AND reservation_expires_at <= now())
        OR (status = 'needs_review' AND review_deadline_at IS NOT NULL AND review_deadline_at <= now()))
    ORDER BY created_at, id
    FOR UPDATE SKIP LOCKED
    LIMIT v_limit
  LOOP
    BEGIN
      IF v_due.status = 'pending_payment' THEN
        PERFORM public._order_transition(v_due.id, 'expired', 'system', NULL, 'order_expiry', 'Reserva vencida',
          public._order_effect_operation_id(v_due.id, NULL, 'expiry'), v_due.environment);
      ELSE
        PERFORM public._order_transition(v_due.id, 'canceled', 'system', NULL, 'order_review_release', 'Prazo de revisão vencido',
          public._order_effect_operation_id(v_due.id, NULL, 'review-expiry'), v_due.environment);
      END IF;
      v_processed := v_processed + 1;
    EXCEPTION WHEN OTHERS THEN
      v_failed := v_failed + 1;
      v_errors := left(v_errors || SQLSTATE || ':' || split_part(SQLERRM, ':', 1) || '; ', 1000);
    END;
  END LOOP;
  UPDATE public.order_job_runs SET finished_at = now(), processed = v_processed, failed = v_failed,
    error_summary = NULLIF(v_errors, '') WHERE id = v_run_id;
  RETURN v_run_id;
END;
$function$;

CREATE FUNCTION public.expire_due_orders(p_limit integer DEFAULT 200)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
BEGIN
  RETURN public._expire_due_orders_core(p_limit, NULL);
END;
$function$;

CREATE FUNCTION public.admin_order_create_test(p_payload jsonb, p_operation_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501'; END IF;
  RETURN public._order_create_test(p_payload, p_operation_id, v_uid);
END;
$function$;
CREATE FUNCTION public.admin_order_cancel_test(p_order_id uuid, p_operation_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE((SELECT test_orders_enabled FROM public.commerce_settings WHERE id = true), false) THEN RAISE EXCEPTION 'ORDER_TEST_DISABLED: O modo de homologação está desabilitado' USING ERRCODE = '42501'; END IF;
  RETURN public._order_cancel(p_order_id, p_operation_id, v_uid);
END;
$function$;
CREATE FUNCTION public.admin_order_flag_review_test(p_order_id uuid, p_operation_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE((SELECT test_orders_enabled FROM public.commerce_settings WHERE id = true), false) THEN RAISE EXCEPTION 'ORDER_TEST_DISABLED: O modo de homologação está desabilitado' USING ERRCODE = '42501'; END IF;
  RETURN public._order_flag_review(p_order_id, p_operation_id, v_uid);
END;
$function$;
CREATE FUNCTION public.admin_order_resolve_review_test(p_order_id uuid, p_operation_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE((SELECT test_orders_enabled FROM public.commerce_settings WHERE id = true), false) THEN RAISE EXCEPTION 'ORDER_TEST_DISABLED: O modo de homologação está desabilitado' USING ERRCODE = '42501'; END IF;
  RETURN public._order_resolve_review(p_order_id, p_operation_id, v_uid);
END;
$function$;
CREATE FUNCTION public.admin_expire_due_test_orders(p_limit integer DEFAULT 200)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501'; END IF;
  RETURN public._expire_due_orders_core(p_limit, 'test');
END;
$function$;
CREATE FUNCTION public.admin_set_test_orders_enabled(p_enabled boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.has_role(v_uid, 'admin'::public.app_role) THEN RAISE EXCEPTION 'Acesso restrito a administradoras' USING ERRCODE = '42501'; END IF;
  UPDATE public.commerce_settings SET test_orders_enabled = COALESCE(p_enabled, false) WHERE id = true;
  RETURN COALESCE(p_enabled, false);
END;
$function$;

REVOKE ALL ON FUNCTION public._order_effect_operation_id(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._order_insert_core(public.order_environment, jsonb, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._order_create_test(jsonb, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._order_create_production(jsonb, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._order_transition(uuid, public.order_status, public.order_actor_type, uuid, text, text, uuid, public.order_environment) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._order_cancel(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._order_flag_review(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._order_resolve_review(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._order_expire(uuid, uuid, public.order_environment) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._order_confirm_sale(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public._expire_due_orders_core(integer, public.order_environment) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.expire_due_orders(integer) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.admin_order_create_test(jsonb, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_order_cancel_test(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_order_flag_review_test(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_order_resolve_review_test(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_expire_due_test_orders(integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_test_orders_enabled(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_order_create_test(jsonb, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_order_cancel_test(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_order_flag_review_test(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_order_resolve_review_test(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_expire_due_test_orders(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_test_orders_enabled(boolean) TO authenticated;