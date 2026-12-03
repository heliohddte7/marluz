import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "./public-client";
import { toCategory, toProduct, type DbImage, type DbProduct, type DbVariant } from "./mappers";
import { storeConfig } from "@/config/store";

// Leituras públicas: as regras do banco (RLS) só devolvem itens ativos/publicados.
export const dbListCategories = createServerFn({ method: "GET" }).handler(async () => {
  const sb = createPublicClient();
  const { data, error } = await sb.from("categories").select("*").eq("is_active", true).order("display_order");
  if (error) throw new Error(error.message);
  return data.map(toCategory);
});

async function loadProducts(filter: { categoryId?: string | undefined; featured?: boolean | undefined; search?: string | undefined; slug?: string | undefined; ids?: string[] | undefined }) {
  if (filter.ids && !filter.ids.length) return [];
  const sb = createPublicClient();
  let q = sb.from("products").select("*").eq("status", "active").order("created_at", { ascending: false });
  if (filter.categoryId) q = q.eq("category_id", filter.categoryId);
  if (filter.featured) q = q.eq("featured", true);
  if (filter.slug) q = q.eq("slug", filter.slug);
  if (filter.ids) q = q.in("id", filter.ids);
  if (filter.search) q = q.ilike("name", `%${filter.search.replace(/[%_,]/g, "")}%`);
  const { data: products, error } = await q;
  if (error) throw new Error(error.message);
  if (!products.length) return [];
  const ids = products.map((p) => p.id);
  const [{ data: variants }, { data: images }] = await Promise.all([
    sb.from("product_variants").select("*").in("product_id", ids).eq("is_active", true),
    sb.from("product_images").select("*").in("product_id", ids),
  ]);
  const imgs = (images ?? []) as DbImage[];
  const urls = new Map<string, string>();
  if (imgs.length) {
    const { data: signed } = await sb.storage.from("product-images").createSignedUrls(imgs.map((i) => i.storage_path), storeConfig.imageUrlTtl);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  return (products as DbProduct[]).map((p) =>
    toProduct(p, ((variants ?? []) as DbVariant[]).filter((v) => v.product_id === p.id),
      imgs.filter((i) => i.product_id === p.id).map((i) => ({ ...i, url: urls.get(i.storage_path) ?? null }))));
}

export const dbListProducts = createServerFn({ method: "GET" })
  .inputValidator((d: { categoryId?: string | undefined; featured?: boolean | undefined; search?: string | undefined }) => d)
  .handler(async ({ data }) => loadProducts({ categoryId: data.categoryId, featured: data.featured, search: data.search?.trim() || undefined }));

export const dbGetProduct = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string }) => d)
  .handler(async ({ data }) => (await loadProducts({ slug: data.slug }))[0] ?? null);

export const dbGetProductsByIds = createServerFn({ method: "GET" })
  .inputValidator((d: { ids: string[] }) => ({
    ids: [...new Set(d.ids.filter((id) => typeof id === "string" && id.trim().length > 0))].slice(0, 100),
  }))
  .handler(async ({ data }) => loadProducts({ ids: data.ids }));
