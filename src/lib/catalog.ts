import type { Category, ProductWithVariants } from "@/types/catalog";
import { demoCategories } from "@/data/demo/categories";
import { demoProducts } from "@/data/demo/products";
import { storeConfig } from "@/config/store";
import { dbGetProduct, dbGetProductsByIds, dbListCategories, dbListProducts } from "@/lib/db/catalog.functions";

// Contrato único de acesso a dados. As telas só usam `catalog`.
// Para trocar por Supabase externo ou outro backend, crie outra implementação
// de CatalogRepository e altere apenas a exportação abaixo.
export interface CatalogRepository {
  listCategories(): Promise<Category[]>;
  getCategoryBySlug(slug: string): Promise<Category | null>;
  listProducts(filter?: { categoryId?: string | undefined; featured?: boolean | undefined; search?: string | undefined }): Promise<ProductWithVariants[]>;
  getProductBySlug(slug: string): Promise<ProductWithVariants | null>;
  getProductsByIds(ids: string[]): Promise<ProductWithVariants[]>;
}

const demoRepository: CatalogRepository = {
  async listCategories() {
    return demoCategories.filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
  },
  async getCategoryBySlug(slug) {
    return demoCategories.find((c) => c.slug === slug && c.isActive) ?? null;
  },
  async listProducts(filter = {}) {
    const q = filter.search?.trim().toLowerCase();
    return demoProducts.filter(
      (p) =>
        p.status === "active" &&
        (!filter.categoryId || p.categoryId === filter.categoryId) &&
        (!filter.featured || p.featured) &&
        (!q || p.name.toLowerCase().includes(q)),
    );
  },
  async getProductBySlug(slug) {
    return demoProducts.find((p) => p.slug === slug && p.status === "active") ?? null;
  },
  async getProductsByIds(ids) {
    if (!ids.length) return [];
    const set = new Set(ids);
    return demoProducts.filter((p) => p.status === "active" && set.has(p.id));
  },
};

// Catálogo real (banco). As regras de acesso do banco só devolvem itens publicados.
const databaseRepository: CatalogRepository = {
  listCategories: () => dbListCategories(),
  async getCategoryBySlug(slug) {
    return (await dbListCategories()).find((c) => c.slug === slug) ?? null;
  },
  listProducts: (filter = {}) => dbListProducts({ data: filter }),
  getProductBySlug: (slug) => dbGetProduct({ data: { slug } }),
  getProductsByIds: (ids) => (ids.length ? dbGetProductsByIds({ data: { ids } }) : Promise.resolve([])),
};

// Fonte escolhida em config/store.ts (catalogSource). Nunca mistura demo e real.
export const catalog: CatalogRepository = storeConfig.catalogSource === "database" ? databaseRepository : demoRepository;
