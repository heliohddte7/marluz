CREATE OR REPLACE FUNCTION public._order_transition(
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
    IF v_history.to_status = p_to_status AND v_history.actor_type = p_actor_type AND v_history.reason IS NOT DISTINCT FROM p_reason THEN RETURN p_order_id; END IF;
    RAISE EXCEPTION 'ORDER_OP_CONFLICT: Identificador de operação já utilizado com outros dados' USING ERRCODE = '23505';
  END IF;

  IF p_actor_type = 'admin' AND v_order.status = 'pending_payment'
     AND v_order.reservation_expires_at IS NOT NULL AND v_order.reservation_expires_at <= now()
     AND p_to_status <> 'expired' THEN
    PERFORM public._order_transition(p_order_id, 'expired', 'system', NULL, 'order_expiry',
      'Reserva vencida verificada antes da ação', public._order_effect_operation_id(p_order_id, NULL, 'lazy-expiry'), v_order.environment);
    RETURN p_order_id;
  ELSIF p_actor_type = 'admin' AND v_order.status = 'needs_review'
     AND v_order.review_deadline_at IS NOT NULL AND v_order.review_deadline_at <= now() THEN
    PERFORM public._order_transition(p_order_id, 'canceled', 'system', NULL, 'order_review_release',
      'Revisão vencida verificada antes da ação', public._order_effect_operation_id(p_order_id, NULL, 'lazy-review-expiry'), v_order.environment);
    RETURN p_order_id;
  END IF;

  SELECT * INTO v_rule FROM public.order_status_transitions
  WHERE from_status = v_order.status AND to_status = p_to_status
    AND from_payment_status = v_order.payment_status AND actor_type = p_actor_type AND is_active
  ORDER BY created_at LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_INVALID_TRANSITION: Transição não permitida para o estado atual' USING ERRCODE = 'check_violation'; END IF;

  IF v_rule.stock_effect LIKE 'release_%' THEN
    SELECT count(*) INTO v_active_count FROM public.stock_reservations WHERE order_id = p_order_id AND status = 'active';
    IF v_active_count < 1 THEN RAISE EXCEPTION 'ORDER_RESERVATION_INTEGRITY: Pedido sem reserva ativa para liberação' USING ERRCODE = 'check_violation'; END IF;
    v_release_reason := CASE v_rule.stock_effect WHEN 'release_cancel' THEN 'order_cancel' WHEN 'release_expiry' THEN 'order_expiry' ELSE 'order_review_release' END;
    v_release_status := CASE WHEN v_rule.stock_effect = 'release_expiry' THEN 'expired'::public.stock_reservation_status ELSE 'released'::public.stock_reservation_status END;
    FOR v_reservation IN SELECT * FROM public.stock_reservations WHERE order_id = p_order_id AND status = 'active' ORDER BY variant_id
    LOOP
      PERFORM public._stock_apply(public._order_effect_operation_id(p_order_id, v_reservation.variant_id, v_release_reason),
        v_reservation.variant_id, 'reservation_release', v_reservation.quantity, v_release_reason,
        COALESCE(p_notes, 'Liberação de reserva de homologação'), p_actor_id, 'order', p_order_id::text);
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

  INSERT INTO public.order_status_history (order_id, from_status, to_status, from_payment_status, to_payment_status,
    actor_type, actor_id, reason, notes, operation_id)
  VALUES (p_order_id, v_order.status, p_to_status, v_order.payment_status, v_rule.to_payment_status,
    p_actor_type, p_actor_id, p_reason, NULLIF(btrim(COALESCE(p_notes, '')), ''), p_operation_id);
  RETURN p_order_id;
END;
$function$;
REVOKE ALL ON FUNCTION public._order_transition(uuid, public.order_status, public.order_actor_type, uuid, text, text, uuid, public.order_environment) FROM PUBLIC, anon, authenticated;