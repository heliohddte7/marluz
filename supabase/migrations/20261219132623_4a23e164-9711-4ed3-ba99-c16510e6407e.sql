ALTER TABLE public.stock_movements
  ADD COLUMN reserved_delta integer NOT NULL DEFAULT 0,
  ADD COLUMN previous_reserved integer NOT NULL DEFAULT 0,
  ADD COLUMN resulting_reserved integer NOT NULL DEFAULT 0;

ALTER TABLE public.stock_movements
  ADD CONSTRAINT stock_movements_delta_extended_chk CHECK (
    ((movement_type = 'opening_balance') AND quantity_delta >= 0 AND reserved_delta = 0) OR
    ((movement_type = 'entry') AND quantity_delta > 0 AND reserved_delta = 0) OR
    ((movement_type = 'exit') AND quantity_delta < 0 AND reserved_delta = 0) OR
    ((movement_type = 'adjustment') AND quantity_delta <> 0 AND reserved_delta = 0) OR
    ((movement_type = 'reservation') AND quantity_delta = 0 AND reserved_delta > 0) OR
    ((movement_type = 'reservation_release') AND quantity_delta = 0 AND reserved_delta < 0) OR
    ((movement_type = 'sale') AND quantity_delta = reserved_delta AND quantity_delta < 0)
  ) NOT VALID;
ALTER TABLE public.stock_movements VALIDATE CONSTRAINT stock_movements_delta_extended_chk;
ALTER TABLE public.stock_movements DROP CONSTRAINT stock_movements_delta_chk;
ALTER TABLE public.stock_movements RENAME CONSTRAINT stock_movements_delta_extended_chk TO stock_movements_delta_chk;

ALTER TABLE public.stock_movements
  ADD CONSTRAINT stock_movements_reason_extended_chk CHECK (
    ((movement_type = 'opening_balance') AND reason = 'opening_balance') OR
    ((movement_type = 'entry') AND reason IN ('receipt', 'customer_return', 'other_entry')) OR
    ((movement_type = 'exit') AND reason IN ('loss', 'damage', 'sample_internal', 'other_exit')) OR
    ((movement_type = 'adjustment') AND reason IN ('physical_count', 'discrepancy_fix')) OR
    ((movement_type = 'reservation') AND reason = 'order_reservation') OR
    ((movement_type = 'reservation_release') AND reason IN ('order_cancel', 'order_expiry', 'order_review_release')) OR
    ((movement_type = 'sale') AND reason = 'order_sale')
  ) NOT VALID;
ALTER TABLE public.stock_movements VALIDATE CONSTRAINT stock_movements_reason_extended_chk;
ALTER TABLE public.stock_movements DROP CONSTRAINT stock_movements_reason_chk;
ALTER TABLE public.stock_movements RENAME CONSTRAINT stock_movements_reason_extended_chk TO stock_movements_reason_chk;

ALTER TABLE public.stock_movements
  ADD CONSTRAINT stock_movements_reserved_math_chk CHECK (resulting_reserved = previous_reserved + reserved_delta) NOT VALID,
  ADD CONSTRAINT stock_movements_previous_reserved_check CHECK (previous_reserved >= 0) NOT VALID,
  ADD CONSTRAINT stock_movements_resulting_reserved_check CHECK (resulting_reserved >= 0) NOT VALID,
  ADD CONSTRAINT stock_movements_reserved_within_physical_chk CHECK (resulting_reserved <= resulting_stock) NOT VALID;
ALTER TABLE public.stock_movements VALIDATE CONSTRAINT stock_movements_reserved_math_chk;
ALTER TABLE public.stock_movements VALIDATE CONSTRAINT stock_movements_previous_reserved_check;
ALTER TABLE public.stock_movements VALIDATE CONSTRAINT stock_movements_resulting_reserved_check;
ALTER TABLE public.stock_movements VALIDATE CONSTRAINT stock_movements_reserved_within_physical_chk;

ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_reserved_within_physical_chk CHECK (reserved_stock <= physical_stock) NOT VALID;
ALTER TABLE public.product_variants VALIDATE CONSTRAINT product_variants_reserved_within_physical_chk;