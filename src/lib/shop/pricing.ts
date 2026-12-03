import type { Product, ProductVariant } from "@/types/catalog";

/**
 * Política centralizada de preços (apenas exibição/estimativa no navegador).
 * Valores apresentados no navegador não são autoritativos para pagamento:
 * o checkout futuro recalculará preços no servidor antes de criar pedidos.
 *
 * Precedência exata:
 * 1. Preço específico da variante (price > 0) — substitui o preço do produto (promoção não se aplica).
 * 2. Preço promocional válido do produto (salePrice > 0 e salePrice < price).
 * 3. Preço regular do produto (price > 0).
 */
export type PriceSource = "variant" | "sale" | "regular";

export interface ResolvedPrice {
  unitCents: number;
  compareAtCents: number | null;
  source: PriceSource;
}

function isPositiveFinite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function resolveUnitPrice(
  product: Pick<Product, "price" | "salePrice">,
  variant?: Pick<ProductVariant, "price"> | null,
): ResolvedPrice | null {
  if (isPositiveFinite(variant?.price)) {
    return {
      unitCents: toCents(variant.price),
      compareAtCents: null,
      source: "variant",
    };
  }

  if (!isPositiveFinite(product.price)) {
    return null;
  }

  if (isPositiveFinite(product.salePrice) && product.salePrice < product.price) {
    return {
      unitCents: toCents(product.salePrice),
      compareAtCents: toCents(product.price),
      source: "sale",
    };
  }

  return {
    unitCents: toCents(product.price),
    compareAtCents: null,
    source: "regular",
  };
}

export function calcLineSubtotalCents(unitCents: number, quantity: number): number {
  return unitCents * quantity;
}

export function calcEligibleSubtotalCents(
  lines: ReadonlyArray<{ eligible: boolean; subtotalCents: number }>,
): number {
  return lines.reduce((sum, line) => (line.eligible ? sum + line.subtotalCents : sum), 0);
}