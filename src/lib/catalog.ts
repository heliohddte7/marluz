import type { Category, ProductWithVariants } from "@/types/catalog";
import { demoCategories } from "@/data/demo/categories";
import { demoProducts } from "@/data/demo/products";

// Contrato único de acesso a dados. As telas só usam `catalog`.
// Para trocar por Supabase externo ou outro backend, crie outra implementação
// de CatalogRepository e altere apenas a exportação abaixo.
export interface CatalogRepository {
  listCategories(): Promise<Category[]>;
  getCategoryBySlug(slug: string): Promise<Category | null>;
  listProducts(filter?: { categoryId?: string | undefined; featured?: boolean | undefined; search?: string | undefined }): Promise<ProductWithVariants[]>;
  getProductBySlug(slug: string): Promise<ProductWithVariants | null>;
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
        p.status === "published" &&
        (!filter.categoryId || p.categoryId === filter.categoryId) &&
        (!filter.featured || p.featured) &&
        (!q || p.name.toLowerCase().includes(q)),
    );
  },
  async getProductBySlug(slug) {
    return demoProducts.find((p) => p.slug === slug && p.status === "published") ?? null;
  },
};

export const catalog: CatalogRepository = demoRepository;
