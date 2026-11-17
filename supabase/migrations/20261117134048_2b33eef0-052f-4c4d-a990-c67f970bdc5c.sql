CREATE TYPE public.app_role AS ENUM ('admin');
CREATE TYPE public.product_status AS ENUM ('draft','active','archived');

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
REVOKE ALL ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

-- Categories
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text,
  parent_id uuid REFERENCES public.categories(id) ON DELETE RESTRICT,
  display_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (parent_id IS NULL OR parent_id <> id)
);
GRANT SELECT ON public.categories TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO authenticated;
GRANT ALL ON public.categories TO service_role;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read active categories" ON public.categories FOR SELECT TO anon, authenticated USING (is_active);
CREATE POLICY "admin read categories" ON public.categories FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin write categories" ON public.categories FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER categories_updated BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.prevent_category_cycle() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE cur uuid := NEW.parent_id; depth int := 0;
BEGIN
  WHILE cur IS NOT NULL LOOP
    IF cur = NEW.id THEN RAISE EXCEPTION 'Categoria não pode ser subcategoria de si mesma' USING ERRCODE = 'check_violation'; END IF;
    SELECT parent_id INTO cur FROM public.categories WHERE id = cur;
    depth := depth + 1;
    IF depth > 50 THEN RAISE EXCEPTION 'Hierarquia de categorias inválida'; END IF;
  END LOOP;
  RETURN NEW;
END; $$;
CREATE TRIGGER categories_no_cycle BEFORE INSERT OR UPDATE OF parent_id ON public.categories FOR EACH ROW EXECUTE FUNCTION public.prevent_category_cycle();

-- Products
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sku_base text UNIQUE,
  description text NOT NULL DEFAULT '',
  category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
  brand text,
  regular_price numeric(10,2) NOT NULL CHECK (regular_price > 0),
  sale_price numeric(10,2) CHECK (sale_price IS NULL OR (sale_price > 0 AND sale_price < regular_price)),
  track_inventory boolean NOT NULL DEFAULT true,
  default_min_stock int NOT NULL DEFAULT 0 CHECK (default_min_stock >= 0),
  status public.product_status NOT NULL DEFAULT 'draft',
  featured boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_category_idx ON public.products(category_id);
GRANT SELECT ON public.products TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_product_public(_product_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.products p JOIN public.categories c ON c.id = p.category_id
    WHERE p.id = _product_id AND p.status = 'active' AND c.is_active)
$$;
REVOKE ALL ON FUNCTION public.is_product_public(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_product_public(uuid) TO anon, authenticated, service_role;

CREATE POLICY "public read active products" ON public.products FOR SELECT TO anon, authenticated USING (public.is_product_public(id));
CREATE POLICY "admin read products" ON public.products FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin write products" ON public.products FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER products_updated BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Variants
CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sku text NOT NULL UNIQUE CHECK (length(trim(sku)) > 0),
  size text,
  color_name text,
  color_hex text CHECK (color_hex IS NULL OR color_hex ~ '^#[0-9a-fA-F]{6}$'),
  price_override numeric(10,2) CHECK (price_override IS NULL OR price_override > 0),
  physical_stock int NOT NULL DEFAULT 0 CHECK (physical_stock >= 0),
  reserved_stock int NOT NULL DEFAULT 0 CHECK (reserved_stock >= 0),
  min_stock int CHECK (min_stock IS NULL OR min_stock >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX product_variants_combo_uq ON public.product_variants (product_id, lower(coalesce(size,'')), lower(coalesce(color_name,'')));
GRANT SELECT ON public.product_variants TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_variants TO authenticated;
GRANT ALL ON public.product_variants TO service_role;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read variants" ON public.product_variants FOR SELECT TO anon, authenticated USING (is_active AND public.is_product_public(product_id));
CREATE POLICY "admin read variants" ON public.product_variants FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin write variants" ON public.product_variants FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));
CREATE TRIGGER variants_updated BEFORE UPDATE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Active product needs an active variant (deferred so a save can be done in one transaction)
CREATE OR REPLACE FUNCTION public.check_active_has_variant() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE pid uuid;
BEGIN
  IF TG_TABLE_NAME = 'products' THEN pid := NEW.id; ELSE pid := COALESCE(NEW.product_id, OLD.product_id); END IF;
  IF EXISTS (SELECT 1 FROM public.products WHERE id = pid AND status = 'active')
     AND NOT EXISTS (SELECT 1 FROM public.product_variants WHERE product_id = pid AND is_active) THEN
    RAISE EXCEPTION 'Produto publicado precisa de ao menos uma variante ativa' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END; $$;
CREATE CONSTRAINT TRIGGER products_active_variant AFTER INSERT OR UPDATE ON public.products DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_active_has_variant();
CREATE CONSTRAINT TRIGGER variants_active_variant AFTER UPDATE OR DELETE ON public.product_variants DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_active_has_variant();

-- Images
CREATE TABLE public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  storage_path text NOT NULL UNIQUE,
  alt_text text NOT NULL DEFAULT '',
  display_order int NOT NULL DEFAULT 0,
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX product_images_one_primary ON public.product_images(product_id) WHERE is_primary;
GRANT SELECT ON public.product_images TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.product_images TO authenticated;
GRANT ALL ON public.product_images TO service_role;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public read images" ON public.product_images FOR SELECT TO anon, authenticated USING (public.is_product_public(product_id));
CREATE POLICY "admin read images" ON public.product_images FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin write images" ON public.product_images FOR ALL TO authenticated USING (public.has_role(auth.uid(),'admin')) WITH CHECK (public.has_role(auth.uid(),'admin'));

-- Atomic product save: upserts product + variants (by id) + images, deactivates removed variants.
CREATE OR REPLACE FUNCTION public.admin_save_product(payload jsonb) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE pid uuid; v jsonb; img jsonb; keep_ids uuid[] := '{}'; vid uuid; img_ids uuid[] := '{}'; iid uuid;
BEGIN
  IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'Acesso negado' USING ERRCODE = '42501'; END IF;
  pid := NULLIF(payload->>'id','')::uuid;
  IF pid IS NULL THEN
    INSERT INTO public.products (name, slug, sku_base, description, category_id, brand, regular_price, sale_price, track_inventory, default_min_stock, status, featured)
    VALUES (payload->>'name', payload->>'slug', NULLIF(payload->>'sku_base',''), COALESCE(payload->>'description',''), (payload->>'category_id')::uuid,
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

-- Storage policies (bucket created separately, private)
CREATE POLICY "public read images of active products" ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'product-images' AND EXISTS (SELECT 1 FROM public.product_images i WHERE i.storage_path = storage.objects.name AND public.is_product_public(i.product_id)));
CREATE POLICY "admin read product images" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'product-images' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin insert product images" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'product-images' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin update product images" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'product-images' AND public.has_role(auth.uid(),'admin'));
CREATE POLICY "admin delete product images" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'product-images' AND public.has_role(auth.uid(),'admin'));