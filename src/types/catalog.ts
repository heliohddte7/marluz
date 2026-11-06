// Contratos de dados do catálogo. Espelham a futura estrutura persistente.

export type PublicationStatus = "draft" | "published" | "archived";
export type VariantStatus = "active" | "inactive";
export type StockStatus = "out_of_stock" | "low_stock" | "normal";

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
  parentId?: string | null;
}

export interface ProductImage {
  url: string | null; // null = placeholder demonstrativo
  alt: string;
  isDemo: boolean;
}

export interface Product {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string;
  categoryId: string;
  subcategory?: string;
  brand: string;
  images: ProductImage[];
  price: number;
  salePrice?: number | null | undefined;
  status: PublicationStatus;
  trackStock: boolean;
  /** Estoque mínimo padrão do produto (0 permitido). */
  defaultMinStock: number;
  featured?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  size: string;
  color: string;
  colorHex?: string;
  price?: number | null;
  /** Estoque físico. */
  quantity: number;
  reserved: number;
  /** undefined/null = herda o padrão do produto; 0 = substituição explícita. */
  minStock?: number | null | undefined;
  status: VariantStatus;
}

export interface ProductWithVariants extends Product {
  variants: ProductVariant[];
}

// Previsto para etapas futuras (somente backend).
export interface StockMovement {
  id: string;
  variantId: string;
  type: "in" | "out" | "reserve" | "release" | "adjust";
  quantity: number;
  reason?: string;
  orderId?: string | null;
  createdAt: string;
}
