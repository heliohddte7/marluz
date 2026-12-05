import { createServerFn } from "@tanstack/react-start";
import { createPublicClient } from "./public-client";
import { toCategory } from "./mappers";
import { loadProducts } from "./catalog.server";

// Leituras públicas: as regras do banco (RLS) só devolvem itens ativos/publicados.
export const dbListCategories = createServerFn({ method: "GET" }).handler(async () => {
  const sb = createPublicClient();
  const { data, error } = await sb.from("categories").select("*").eq("is_active", true).order("display_order");
  if (error) throw new Error(error.message);
  return data.map(toCategory);
});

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
