import type { Category, ProductWithVariants } from "@/types/catalog";

// Converte linhas do banco no contrato usado pelas telas.
export type DbCategory = { id: string; name: string; slug: string; description: string | null; parent_id: string | null; display_order: number; is_active: boolean };
export type DbVariant = { id: string; product_id: string; sku: string; size: string | null; color_name: string | null; color_hex: string | null; price_override: number | null; physical_stock: number; reserved_stock: number; min_stock: number | null; is_active: boolean };
export type DbImage = { id: string; product_id: string; variant_id: string | null; storage_path: string; alt_text: string; display_order: number; is_primary: boolean };
export type DbProduct = { id: string; name: string; slug: string; sku_base: string | null; description: string; category_id: string; brand: string | null; regular_price: number; sale_price: number | null; track_inventory: boolean; default_min_stock: number; status: "draft" | "active" | "archived"; featured: boolean; created_at: string; updated_at: string };

export const toCategory = (c: DbCategory): Category => ({ id: c.id, name: c.name, slug: c.slug, ...(c.description ? { description: c.description } : {}), sortOrder: c.display_order, isActive: c.is_active, parentId: c.parent_id });

export function toProduct(p: DbProduct, variants: DbVariant[], images: (DbImage & { url: string | null })[]): ProductWithVariants {
  const imgs = [...images].sort((a, b) => Number(b.is_primary) - Number(a.is_primary) || a.display_order - b.display_order);
  return {
    id: p.id, name: p.name, slug: p.slug, sku: p.sku_base ?? "", description: p.description, categoryId: p.category_id,
    brand: p.brand ?? "", price: Number(p.regular_price), salePrice: p.sale_price === null ? null : Number(p.sale_price),
    status: p.status, trackStock: p.track_inventory, defaultMinStock: p.default_min_stock, featured: p.featured,
    createdAt: p.created_at, updatedAt: p.updated_at,
    images: imgs.length ? imgs.map((i) => ({ url: i.url, alt: i.alt_text || p.name, isDemo: false })) : [{ url: null, alt: p.name, isDemo: false }],
    variants: variants.map((v) => ({
      id: v.id, productId: v.product_id, sku: v.sku, size: v.size ?? "Único", color: v.color_name ?? "Padrão", ...(v.color_hex ? { colorHex: v.color_hex } : {}),
      price: v.price_override === null ? null : Number(v.price_override), quantity: v.physical_stock, reserved: v.reserved_stock,
      minStock: v.min_stock, status: v.is_active ? "active" : "inactive",
    })),
  };
}
