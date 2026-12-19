ALTER TYPE public.stock_movement_type ADD VALUE IF NOT EXISTS 'reservation';
ALTER TYPE public.stock_movement_type ADD VALUE IF NOT EXISTS 'reservation_release';
ALTER TYPE public.stock_movement_type ADD VALUE IF NOT EXISTS 'sale';