-- Testes A da Subetapa 5.2. Todo o script é revertido; usa apenas o produto is_test.
BEGIN;
SELECT set_config('request.jwt.claim.sub', '347a9efc-31e4-4cfa-8d88-af8046c23fc0', true);

DO $test$
DECLARE
  v_payload jsonb;
  v_id uuid;
  v_id2 uuid;
  v_order public.orders;
  v_variant public.product_variants;
  v_count integer;
  v_movement_count integer;
BEGIN
  v_payload := jsonb_build_object(
    'customer', jsonb_build_object('full_name', 'Cliente Homologação', 'email', 'homologacao@example.invalid', 'phone', ''),
    'lines', jsonb_build_array(jsonb_build_object('variant_id', '52000000-0000-4000-8000-000000000102', 'quantity', 2, 'unit_price_cents', 1))
  );

  -- Modo de teste desabilitado recusa.
  BEGIN
    PERFORM public.admin_order_create_test(v_payload, '52000000-0000-4000-8000-000000002000');
    RAISE EXCEPTION 'FALHA A01: criação aceita com modo de teste desabilitado';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%ORDER_TEST_DISABLED%' THEN RAISE; END IF;
  END;

  PERFORM public.admin_set_test_orders_enabled(true);
  IF (SELECT production_orders_enabled FROM public.commerce_settings WHERE id = true) THEN
    RAISE EXCEPTION 'FALHA A02: produção foi habilitada';
  END IF;

  -- Sem papel administrativo recusa.
  PERFORM set_config('request.jwt.claim.sub', '52000000-0000-4000-8000-000000009999', true);
  BEGIN
    PERFORM public.admin_order_create_test(v_payload, '52000000-0000-4000-8000-000000002001');
    RAISE EXCEPTION 'FALHA A03: criação aceita sem admin';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%Acesso restrito%' THEN RAISE; END IF;
  END;
  PERFORM set_config('request.jwt.claim.sub', '347a9efc-31e4-4cfa-8d88-af8046c23fc0', true);

  -- Pedido válido em rascunho, preço promocional no SQL e preço do navegador ignorado.
  v_id := public.admin_order_create_test(v_payload, '52000000-0000-4000-8000-000000002010');
  SELECT * INTO v_order FROM public.orders WHERE id = v_id;
  IF v_order.environment <> 'test' OR v_order.status <> 'pending_payment' OR v_order.payment_status <> 'not_started'
     OR v_order.subtotal_cents <> 16000 OR v_order.total_cents IS NOT NULL THEN
    RAISE EXCEPTION 'FALHA A04: pedido válido ou valores incorretos';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.order_items WHERE order_id = v_id AND unit_price_cents = 8000 AND price_source = 'sale' AND line_total_cents = 16000) THEN
    RAISE EXCEPTION 'FALHA A05: snapshot ou preço promocional incorreto';
  END IF;
  SELECT * INTO v_variant FROM public.product_variants WHERE id = '52000000-0000-4000-8000-000000000102';
  IF v_variant.physical_stock <> 5 OR v_variant.reserved_stock <> 2 THEN RAISE EXCEPTION 'FALHA A06: reserva válida incorreta'; END IF;

  -- Repetição idempotente e conflito controlado.
  v_id2 := public.admin_order_create_test(v_payload, '52000000-0000-4000-8000-000000002010');
  IF v_id2 <> v_id THEN RAISE EXCEPTION 'FALHA A07: idempotência criou outro pedido'; END IF;
  SELECT count(*) INTO v_count FROM public.orders WHERE operation_id = '52000000-0000-4000-8000-000000002010';
  SELECT count(*) INTO v_movement_count FROM public.stock_movements WHERE reference_id = v_id::text AND movement_type = 'reservation';
  IF v_count <> 1 OR v_movement_count <> 1 THEN RAISE EXCEPTION 'FALHA A08: duplicação por operation_id'; END IF;
  BEGIN
    PERFORM public.admin_order_create_test(jsonb_set(v_payload, '{lines,0,quantity}', '3'), '52000000-0000-4000-8000-000000002010');
    RAISE EXCEPTION 'FALHA A09: conflito de operation_id não detectado';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM NOT LIKE '%ORDER_OP_CONFLICT%' THEN RAISE; END IF;
  END;

  -- Preço específico da variante, cancelamento e liberação idempotente.
  v_id := public.admin_order_create_test(
    jsonb_build_object('customer', v_payload->'customer', 'lines', jsonb_build_array(jsonb_build_object('variant_id', '52000000-0000-4000-8000-000000000101', 'quantity', 1, 'unit_price_cents', 1))),
    '52000000-0000-4000-8000-000000002020');
  IF (SELECT subtotal_cents FROM public.orders WHERE id = v_id) <> 12000 THEN RAISE EXCEPTION 'FALHA A10: preço da variante não prevaleceu'; END IF;
  PERFORM public.admin_order_cancel_test(v_id, '52000000-0000-4000-8000-000000002021');
  PERFORM public.admin_order_cancel_test(v_id, '52000000-0000-4000-8000-000000002021');
  SELECT * INTO v_variant FROM public.product_variants WHERE id = '52000000-0000-4000-8000-000000000101';
  IF v_variant.physical_stock <> 1 OR v_variant.reserved_stock <> 0 THEN RAISE EXCEPTION 'FALHA A11: cancelamento não liberou'; END IF;
  SELECT count(*) INTO v_count FROM public.stock_movements WHERE reference_id = v_id::text AND movement_type = 'reservation_release';
  IF v_count <> 1 THEN RAISE EXCEPTION 'FALHA A12: liberação duplicada'; END IF;

  -- Variação inexistente, inativa, repetida e quantidades inválidas.
  BEGIN
    PERFORM public.admin_order_create_test(jsonb_set(v_payload, '{lines,0,variant_id}', to_jsonb('52000000-0000-4000-8000-000000008888'::text)), '52000000-0000-4000-8000-000000002030');
    RAISE EXCEPTION 'FALHA A13: variante inexistente aceita';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%ORDER_VARIANT_NOT_FOUND%' THEN RAISE; END IF; END;
  BEGIN
    PERFORM public.admin_order_create_test(jsonb_set(v_payload, '{lines,0,variant_id}', to_jsonb('52000000-0000-4000-8000-000000000103'::text)), '52000000-0000-4000-8000-000000002031');
    RAISE EXCEPTION 'FALHA A14: variante inativa aceita';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%ORDER_VARIANT_INACTIVE%' THEN RAISE; END IF; END;
  BEGIN
    PERFORM public.admin_order_create_test(jsonb_set(v_payload, '{lines}', jsonb_build_array(v_payload->'lines'->0, v_payload->'lines'->0)), '52000000-0000-4000-8000-000000002032');
    RAISE EXCEPTION 'FALHA A15: variante repetida aceita';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%ORDER_INVALID_LINES%' THEN RAISE; END IF; END;
  BEGIN
    PERFORM public.admin_order_create_test(jsonb_set(v_payload, '{lines,0,quantity}', '0'), '52000000-0000-4000-8000-000000002033');
    RAISE EXCEPTION 'FALHA A16: quantidade zero aceita';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%ORDER_INVALID_QTY%' THEN RAISE; END IF; END;
  BEGIN
    PERFORM public.admin_order_create_test(jsonb_set(v_payload, '{lines,0,quantity}', '21'), '52000000-0000-4000-8000-000000002034');
    RAISE EXCEPTION 'FALHA A17: quantidade 21 aceita';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%ORDER_INVALID_QTY%' THEN RAISE; END IF; END;

  -- Produto comercial publicado nunca entra em pedido de teste.
  BEGIN
    PERFORM public.admin_order_create_test(jsonb_set(v_payload, '{lines,0,variant_id}', to_jsonb('2e88785b-53a8-42f8-b4b2-8c23103ba2c8'::text)), '52000000-0000-4000-8000-000000002035');
    RAISE EXCEPTION 'FALHA A18: produto comercial aceito';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%ORDER_PRODUCT_NOT_TEST%' THEN RAISE; END IF; END;

  -- Estoque insuficiente.
  BEGIN
    PERFORM public.admin_order_create_test(
      jsonb_build_object('customer', v_payload->'customer', 'lines', jsonb_build_array(jsonb_build_object('variant_id', '52000000-0000-4000-8000-000000000101', 'quantity', 2))),
      '52000000-0000-4000-8000-000000002036');
    RAISE EXCEPTION 'FALHA A19: estoque insuficiente aceito';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%ORDER_INSUFFICIENT_STOCK%' THEN RAISE; END IF; END;

  -- Produção permanece recusada e flag de produção não altera o ambiente da rotina de teste.
  BEGIN
    PERFORM public._order_create_production(v_payload, '52000000-0000-4000-8000-000000002040', '347a9efc-31e4-4cfa-8d88-af8046c23fc0');
    RAISE EXCEPTION 'FALHA A20: produção aceita';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%ORDER_PRODUCTION_DISABLED%' THEN RAISE; END IF; END;
  UPDATE public.commerce_settings SET production_orders_enabled = true WHERE id = true;
  v_id := public.admin_order_create_test(v_payload, '52000000-0000-4000-8000-000000002041');
  IF (SELECT environment FROM public.orders WHERE id = v_id) <> 'test' THEN RAISE EXCEPTION 'FALHA A21: configuração converteu teste em produção'; END IF;
  UPDATE public.commerce_settings SET production_orders_enabled = false WHERE id = true;

  -- Produto de teste não pode ser publicado nem aparecer no catálogo público.
  BEGIN
    UPDATE public.products SET status = 'active' WHERE id = '52000000-0000-4000-8000-000000000001';
    RAISE EXCEPTION 'FALHA A22: produto de teste publicado';
  EXCEPTION WHEN OTHERS THEN IF SQLSTATE <> '23514' THEN RAISE; END IF; END;
  IF public.is_product_public('52000000-0000-4000-8000-000000000001') THEN RAISE EXCEPTION 'FALHA A23: produto de teste público'; END IF;

  -- Expiração automática invocável manualmente, idempotente.
  v_id := public.admin_order_create_test(v_payload, '52000000-0000-4000-8000-000000002050');
  UPDATE public.orders SET reservation_expires_at = now() - interval '1 minute' WHERE id = v_id;
  PERFORM public.admin_expire_due_test_orders(200);
  SELECT * INTO v_order FROM public.orders WHERE id = v_id;
  IF v_order.status <> 'expired' OR v_order.payment_status <> 'not_started' THEN RAISE EXCEPTION 'FALHA A24: expiração incorreta'; END IF;
  IF EXISTS (SELECT 1 FROM public.stock_reservations WHERE order_id = v_id AND status <> 'expired') THEN RAISE EXCEPTION 'FALHA A25: reserva não expirada'; END IF;
  SELECT count(*) INTO v_count FROM public.stock_movements WHERE reference_id = v_id::text AND movement_type = 'reservation_release';
  PERFORM public.admin_expire_due_test_orders(200);
  SELECT count(*) INTO v_movement_count FROM public.stock_movements WHERE reference_id = v_id::text AND movement_type = 'reservation_release';
  IF v_count <> 1 OR v_movement_count <> 1 THEN RAISE EXCEPTION 'FALHA A26: expiração duplicada'; END IF;

  -- Revisão mantém reserva, resolução renova prazo e revisão vencida libera.
  v_id := public.admin_order_create_test(v_payload, '52000000-0000-4000-8000-000000002060');
  PERFORM public.admin_order_flag_review_test(v_id, '52000000-0000-4000-8000-000000002061');
  SELECT * INTO v_order FROM public.orders WHERE id = v_id;
  IF v_order.status <> 'needs_review' OR v_order.review_deadline_at IS NULL THEN RAISE EXCEPTION 'FALHA A27: revisão não registrada'; END IF;
  IF EXISTS (SELECT 1 FROM public.stock_reservations WHERE order_id = v_id AND status <> 'active') THEN RAISE EXCEPTION 'FALHA A28: revisão liberou reserva'; END IF;
  PERFORM public.admin_order_resolve_review_test(v_id, '52000000-0000-4000-8000-000000002062');
  SELECT * INTO v_order FROM public.orders WHERE id = v_id;
  IF v_order.status <> 'pending_payment' OR v_order.reservation_expires_at IS NULL OR v_order.review_deadline_at IS NOT NULL THEN RAISE EXCEPTION 'FALHA A29: revisão não resolvida'; END IF;
  PERFORM public.admin_order_flag_review_test(v_id, '52000000-0000-4000-8000-000000002063');
  UPDATE public.orders SET review_deadline_at = now() - interval '1 minute' WHERE id = v_id;
  PERFORM public.admin_expire_due_test_orders(200);
  IF (SELECT status FROM public.orders WHERE id = v_id) <> 'canceled' THEN RAISE EXCEPTION 'FALHA A30: revisão vencida não cancelada'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.stock_movements WHERE reference_id = v_id::text AND reason = 'order_review_release') THEN RAISE EXCEPTION 'FALHA A31: motivo de liberação da revisão ausente'; END IF;

  -- Verificação preguiçosa confirma expiração e não aplica cancelamento solicitado.
  v_id := public.admin_order_create_test(v_payload, '52000000-0000-4000-8000-000000002070');
  UPDATE public.orders SET reservation_expires_at = now() - interval '1 minute' WHERE id = v_id;
  PERFORM public.admin_order_cancel_test(v_id, '52000000-0000-4000-8000-000000002071');
  IF (SELECT status FROM public.orders WHERE id = v_id) <> 'expired' THEN RAISE EXCEPTION 'FALHA A32: expiração preguiçosa desfeita'; END IF;
  IF EXISTS (SELECT 1 FROM public.order_status_history WHERE order_id = v_id AND operation_id = '52000000-0000-4000-8000-000000002071') THEN RAISE EXCEPTION 'FALHA A33: ação tardia foi registrada'; END IF;

  -- Falha na segunda liberação reverte a primeira e mantém o pedido pendente.
  v_id := public.admin_order_create_test(jsonb_build_object('customer', v_payload->'customer', 'lines', jsonb_build_array(
    jsonb_build_object('variant_id', '52000000-0000-4000-8000-000000000101', 'quantity', 1),
    jsonb_build_object('variant_id', '52000000-0000-4000-8000-000000000102', 'quantity', 1)
  )), '52000000-0000-4000-8000-000000002080');
  PERFORM public._stock_apply(public._order_effect_operation_id(v_id, '52000000-0000-4000-8000-000000000102', 'order_cancel'),
    '52000000-0000-4000-8000-000000000102', 'reservation_release', 1, 'order_cancel', 'Conflito intencional do teste',
    '347a9efc-31e4-4cfa-8d88-af8046c23fc0', 'order', v_id::text);
  BEGIN
    PERFORM public.admin_order_cancel_test(v_id, '52000000-0000-4000-8000-000000002081');
    RAISE EXCEPTION 'FALHA A34: conflito intermediário não ocorreu';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%STOCK_OP_CONFLICT%' THEN RAISE; END IF; END;
  IF (SELECT status FROM public.orders WHERE id = v_id) <> 'pending_payment' THEN RAISE EXCEPTION 'FALHA A35: pedido alterado após rollback'; END IF;
  IF (SELECT reserved_stock FROM public.product_variants WHERE id = '52000000-0000-4000-8000-000000000101') <> 1 THEN RAISE EXCEPTION 'FALHA A36: primeira liberação não foi revertida'; END IF;

  -- Movimentos antigos continuam funcionando; movimento de pedido não é manual.
  PERFORM public.admin_stock_move('52000000-0000-4000-8000-000000002090', '52000000-0000-4000-8000-000000000102', 'entry', 1, 'receipt', 'Teste de continuidade');
  PERFORM public.admin_stock_move('52000000-0000-4000-8000-000000002091', '52000000-0000-4000-8000-000000000102', 'exit', 1, 'loss', 'Teste de continuidade');
  BEGIN
    PERFORM public.admin_stock_move('52000000-0000-4000-8000-000000002092', '52000000-0000-4000-8000-000000000102', 'reservation', 1, 'order_reservation', 'manual');
    RAISE EXCEPTION 'FALHA A37: reserva manual aceita';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM NOT LIKE '%STOCK_ORDER_TYPE_RESTRICTED%' THEN RAISE; END IF; END;

  -- CHECK impede reservado acima do físico mesmo no caminho interno.
  PERFORM set_config('marluz.stock_move', 'on', true);
  BEGIN
    UPDATE public.product_variants SET reserved_stock = physical_stock + 1 WHERE id = '52000000-0000-4000-8000-000000000101';
    RAISE EXCEPTION 'FALHA A38: reservado acima do físico aceito';
  EXCEPTION WHEN OTHERS THEN IF SQLSTATE <> '23514' THEN RAISE; END IF; END;
  PERFORM set_config('marluz.stock_move', 'off', true);

  -- Ledger físico e reservado continua igual aos saldos em todas as variantes.
  IF EXISTS (
    SELECT 1 FROM public.product_variants v LEFT JOIN public.stock_movements m ON m.variant_id = v.id
    GROUP BY v.id, v.physical_stock, v.reserved_stock
    HAVING v.physical_stock <> COALESCE(sum(m.quantity_delta), 0) OR v.reserved_stock <> COALESCE(sum(m.reserved_delta), 0)
       OR v.reserved_stock < 0 OR v.reserved_stock > v.physical_stock
  ) THEN RAISE EXCEPTION 'FALHA A39: divergência entre ledger e saldos'; END IF;

  -- Estoque comercial da Etapa 3 permanece inalterado dentro dos testes.
  IF (SELECT sum(physical_stock) FROM public.product_variants WHERE product_id <> '52000000-0000-4000-8000-000000000001') <> 27
     OR (SELECT sum(reserved_stock) FROM public.product_variants WHERE product_id <> '52000000-0000-4000-8000-000000000001') <> 0
     OR (SELECT count(*) FROM public.stock_movements WHERE product_id <> '52000000-0000-4000-8000-000000000001') <> 6 THEN
    RAISE EXCEPTION 'FALHA A40: dados comerciais alterados';
  END IF;
END;
$test$;

-- Mesmo uma administradora não pode alterar diretamente reservas, histórico ou pedidos pela API.
SET LOCAL ROLE authenticated;
DO $security$
BEGIN
  BEGIN
    UPDATE public.stock_reservations SET quantity = quantity WHERE false;
    RAISE EXCEPTION 'FALHA A41: escrita direta em reservas permitida';
  EXCEPTION WHEN OTHERS THEN IF SQLSTATE <> '42501' THEN RAISE; END IF; END;
  BEGIN
    UPDATE public.order_status_history SET notes = notes WHERE false;
    RAISE EXCEPTION 'FALHA A42: escrita direta em histórico permitida';
  EXCEPTION WHEN OTHERS THEN IF SQLSTATE <> '42501' THEN RAISE; END IF; END;
  BEGIN
    DELETE FROM public.orders WHERE false;
    RAISE EXCEPTION 'FALHA A43: remoção direta de pedidos permitida';
  EXCEPTION WHEN OTHERS THEN IF SQLSTATE <> '42501' THEN RAISE; END IF; END;
END;
$security$;
RESET ROLE;

ROLLBACK;
