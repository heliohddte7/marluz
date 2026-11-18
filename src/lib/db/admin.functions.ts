import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { DbCategory, DbImage, DbProduct, DbVariant } from "./mappers";

// Toda operação administrativa: sessão validada (middleware) + papel admin conferido
// aqui + regras do banco (RLS) aplicadas com a identidade da administradora.
type Ctx = { supabase: import("@supabase/supabase-js").SupabaseClient<import("@/integrations/supabase/types").Database>; userId: string };

async function assertAdmin({ supabase, userId }: Ctx) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || !data) throw new Error("Acesso restrito a administradoras.");
}

function friendly(msg: string): string {
  if (/product_variants_sku_key/.test(msg)) return "Este SKU de variação já está em uso.";
  if (/products_sku_base_key/.test(msg)) return "Este SKU principal já está em uso.";
  if (/product_variants_combo_uq/.test(msg)) return "Há uma combinação de tamanho e cor repetida.";
  if (/products_slug_key|categories_slug_key/.test(msg)) return "Já existe um item com este endereço (slug).";
  if (/sale_price/.test(msg)) return "O preço promocional deve ser maior que zero e menor que o preço normal.";
  if (/violates foreign key.*products_category_id_fkey|categories_parent_id_fkey/.test(msg)) return "Esta categoria possui produtos ou subcategorias vinculados. Desative-a em vez de excluir.";
  return msg;
}

export const adminCheck = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  return { isAdmin: !!data };
});

export const adminListCategories = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertAdmin(context);
  const { data, error } = await context.supabase.from("categories").select("*").order("display_order");
  if (error) throw new Error(error.message);
  const { data: used } = await context.supabase.from("products").select("category_id");
  const counts: Record<string, number> = {};
  for (const r of used ?? []) counts[r.category_id] = (counts[r.category_id] ?? 0) + 1;
  return (data as DbCategory[]).map((c) => ({ ...c, product_count: counts[c.id] ?? 0 }));
});

export const adminSaveCategory = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: { id?: string | undefined; name: string; slug: string; description: string; parent_id: string | null; display_order: number; is_active: boolean }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const row = { name: data.name.trim(), slug: data.slug, description: data.description || null, parent_id: data.parent_id, display_order: data.display_order, is_active: data.is_active };
    const res = data.id ? await context.supabase.from("categories").update(row).eq("id", data.id) : await context.supabase.from("categories").insert(row);
    if (res.error) throw new Error(friendly(res.error.message));
    return { ok: true };
  });

export const adminDeleteCategory = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("categories").delete().eq("id", data.id);
    if (error) throw new Error(friendly(error.message));
    return { ok: true };
  });

export const adminListProducts = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  await assertAdmin(context);
  const sb = context.supabase;
  const [{ data: products, error }, { data: variants }, { data: images }] = await Promise.all([
    sb.from("products").select("*").order("updated_at", { ascending: false }),
    sb.from("product_variants").select("*"),
    sb.from("product_images").select("*").eq("is_primary", true),
  ]);
  if (error) throw new Error(error.message);
  const imgs = (images ?? []) as DbImage[];
  const urls = new Map<string, string>();
  if (imgs.length) {
    const { data: s } = await sb.storage.from("product-images").createSignedUrls(imgs.map((i) => i.storage_path), 3600);
    for (const x of s ?? []) if (x.path && x.signedUrl) urls.set(x.path, x.signedUrl);
  }
  return (products as DbProduct[]).map((p) => {
    const img = imgs.find((i) => i.product_id === p.id);
    return { ...p, thumb: img ? urls.get(img.storage_path) ?? null : null, variants: ((variants ?? []) as DbVariant[]).filter((v) => v.product_id === p.id) };
  });
});

export const adminGetProduct = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const sb = context.supabase;
    const { data: p, error } = await sb.from("products").select("*").eq("id", data.id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!p) return null;
    const [{ data: variants }, { data: images }] = await Promise.all([
      sb.from("product_variants").select("*").eq("product_id", data.id).order("created_at"),
      sb.from("product_images").select("*").eq("product_id", data.id).order("display_order"),
    ]);
    const imgs = (images ?? []) as DbImage[];
    const urls = new Map<string, string>();
    if (imgs.length) {
      const { data: s } = await sb.storage.from("product-images").createSignedUrls(imgs.map((i) => i.storage_path), 3600);
      for (const x of s ?? []) if (x.path && x.signedUrl) urls.set(x.path, x.signedUrl);
    }
    return { product: p as DbProduct, variants: (variants ?? []) as DbVariant[], images: imgs.map((i) => ({ ...i, url: urls.get(i.storage_path) ?? null })) };
  });

export interface SaveProductPayload {
  id?: string | undefined;
  name: string; slug: string; sku_base: string; description: string; category_id: string; brand: string;
  regular_price: number; sale_price: number | null; track_inventory: boolean; default_min_stock: number;
  status: "draft" | "active" | "archived"; featured: boolean;
  variants: { id?: string | undefined; sku: string; size: string; color_name: string; color_hex: string; price_override: string; physical_stock: number; min_stock: string; is_active: boolean }[];
  images: { id?: string | undefined; storage_path: string; alt_text: string; display_order: number; is_primary: boolean; variant_id: string | null }[];
}

export const adminSaveProduct = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: SaveProductPayload) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    // Salvamento atômico no banco (produto + variações por id + imagens).
    const { data: id, error } = await context.supabase.rpc("admin_save_product", { payload: data as never });
    if (error) throw new Error(friendly(error.message));
    // Remove do armazenamento arquivos que deixaram de estar vinculados ao produto.
    const pid = id as string;
    const { data: files } = await context.supabase.storage.from("product-images").list(pid, { limit: 1000 });
    const keep = new Set(data.images.map((i) => i.storage_path));
    const orphans = (files ?? []).map((f) => `${pid}/${f.name}`).filter((p) => !keep.has(p));
    if (orphans.length) await context.supabase.storage.from("product-images").remove(orphans);
    return { id: pid };
  });

export const adminSetStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; status: "draft" | "active" | "archived" }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("products").update({ status: data.status }).eq("id", data.id);
    if (error) throw new Error(friendly(error.message));
    return { ok: true };
  });

export const adminRemoveFiles = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((d: { paths: string[] }) => d)
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.paths.length) await context.supabase.storage.from("product-images").remove(data.paths);
    return { ok: true };
  });
