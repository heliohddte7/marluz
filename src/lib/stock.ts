import type { Product, ProductVariant, StockStatus } from "@/types/catalog";

// Regras apenas para EXIBIÇÃO. Operações críticas serão validadas no backend.

export function getAvailable(v: Pick<ProductVariant, "quantity" | "reserved">): number {
  return v.quantity - v.reserved;
}

export function getEffectiveMinStock(
  v: Pick<ProductVariant, "minStock">,
  p: Pick<Product, "defaultMinStock">,
): number {
  return v.minStock === undefined || v.minStock === null ? p.defaultMinStock : v.minStock;
}

export function getVariantStockStatus(
  v: Pick<ProductVariant, "quantity" | "reserved" | "minStock">,
  p: Pick<Product, "defaultMinStock">,
): StockStatus {
  const available = getAvailable(v);
  if (available <= 0) return "out_of_stock";
  if (available <= getEffectiveMinStock(v, p)) return "low_stock";
  return "normal";
}

export const stockStatusLabel: Record<StockStatus, string> = {
  out_of_stock: "Esgotado",
  low_stock: "Estoque baixo",
  normal: "Disponível",
};
