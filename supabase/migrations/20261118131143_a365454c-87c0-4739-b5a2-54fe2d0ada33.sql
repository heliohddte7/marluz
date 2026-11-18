CREATE OR REPLACE FUNCTION public.admin_save_product(payload jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE pid uuid; v jsonb; img jsonb; keep_ids uuid[] := '{}'; vid uuid; img_ids uuid[] := '{}'; iid uuid;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501'; END IF;
  pid := NULLIF(payload->>'id','')::uuid;
  IF pid IS NULL OR NOT EXISTS (SELECT 1 FROM public.products WHERE id = pid) THEN
    INSERT INTO public.products (id, name, slug, sku_base, description, category_id, brand, regular_price, sale_price, track_inventory, default_min_stock, status, featured)
    VALUES (COALESCE(pid, gen_random_uuid()), payload->>'name', payload->>'slug', NULLIF(payload->>'sku_base',''), COALESCE(payload->>'description',''), (payload->>'category_id')::uuid,
      NULLIF(payload->>'brand',''), (payload->>'regular_price')::numeric, NULLIF(payload->>'sale_price','')::numeric,
      COALESCE((payload->>'track_inventory')::boolean, true), COALESCE((payload->>'default_min_stock')::int, 0),
      COALESCE(payload->>'status','draft')::public.product_status, COALESCE((payload->>'featured')::boolean, false))
    RETURNING id INTO pid;
  ELSE
    UPDATE public.products SET name = payload->>'name', slug = payload->>'slug', sku_base = NULLIF(payload->>'sku_base',''),
      description = COALESCE(payload->>'description',''), category_id = (payload->>'category_id')::uuid, brand = NULLIF(payload->>'brand',''),
      regular_price = (payload->>'regular_price')::numeric, sale_price = NULLIF(payload->>'sale_price','')::numeric,
      track_inventory = COALESCE((payload->>'track_inventory')::boolean, true), default_min_stock = COALESCE((payload->>'default_min_stock')::int, 0),
      status = COALESCE(payload->>'status','draft')::public.product_status, featured = COALESCE((payload->>'featured')::boolean, false)
    WHERE id = pid;
    IF NOT FOUND THEN RAISE EXCEPTION 'Produto não encontrado'; END IF;
  END IF;

  FOR v IN SELECT * FROM jsonb_array_elements(COALESCE(payload->'variants','[]'::jsonb)) LOOP
    vid := NULLIF(v->>'id','')::uuid;
    IF vid IS NOT NULL AND EXISTS (SELECT 1 FROM public.product_variants WHERE id = vid AND product_id = pid) THEN
      UPDATE public.product_variants SET sku = v->>'sku', size = NULLIF(v->>'size',''), color_name = NULLIF(v->>'color_name',''),
        color_hex = NULLIF(v->>'color_hex',''), price_override = NULLIF(v->>'price_override','')::numeric,
        physical_stock = COALESCE((v->>'physical_stock')::int,0), min_stock = NULLIF(v->>'min_stock','')::int,
        is_active = COALESCE((v->>'is_active')::boolean, true)
      WHERE id = vid;
    ELSE
      INSERT INTO public.product_variants (product_id, sku, size, color_name, color_hex, price_override, physical_stock, min_stock, is_active)
      VALUES (pid, v->>'sku', NULLIF(v->>'size',''), NULLIF(v->>'color_name',''), NULLIF(v->>'color_hex',''),
        NULLIF(v->>'price_override','')::numeric, COALESCE((v->>'physical_stock')::int,0), NULLIF(v->>'min_stock','')::int,
        COALESCE((v->>'is_active')::boolean, true))
      RETURNING id INTO vid;
    END IF;
    keep_ids := keep_ids || vid;
  END LOOP;
  UPDATE public.product_variants SET is_active = false WHERE product_id = pid AND NOT (id = ANY(keep_ids));

  UPDATE public.product_images SET is_primary = false WHERE product_id = pid;
  FOR img IN SELECT * FROM jsonb_array_elements(COALESCE(payload->'images','[]'::jsonb)) LOOP
    iid := NULLIF(img->>'id','')::uuid;
    IF iid IS NOT NULL AND EXISTS (SELECT 1 FROM public.product_images WHERE id = iid AND product_id = pid) THEN
      UPDATE public.product_images SET alt_text = COALESCE(img->>'alt_text',''), display_order = COALESCE((img->>'display_order')::int,0),
        is_primary = COALESCE((img->>'is_primary')::boolean,false), variant_id = NULLIF(img->>'variant_id','')::uuid WHERE id = iid;
    ELSE
      INSERT INTO public.product_images (product_id, storage_path, alt_text, display_order, is_primary, variant_id)
      VALUES (pid, img->>'storage_path', COALESCE(img->>'alt_text',''), COALESCE((img->>'display_order')::int,0),
        COALESCE((img->>'is_primary')::boolean,false), NULLIF(img->>'variant_id','')::uuid) RETURNING id INTO iid;
    END IF;
    img_ids := img_ids || iid;
  END LOOP;
  DELETE FROM public.product_images WHERE product_id = pid AND NOT (id = ANY(img_ids));
  RETURN pid;
END; $$;
REVOKE ALL ON FUNCTION public.admin_save_product(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_product(jsonb) TO authenticated;
CREATE INDEX IF NOT EXISTS categories_parent_idx ON public.categories(parent_id);
CREATE INDEX IF NOT EXISTS product_images_variant_idx ON public.product_images(variant_id);