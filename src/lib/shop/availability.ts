import type { ProductVariant, ProductWithVariants } from "@/types/catalog";
import { getAvailable } from "@/lib/stock";
import type { CartItem } from "./cart";
import {
  calcEligibleSubtotalCents,
  calcLineSubtotalCents,
  resolveUnitPrice,
  type ResolvedPrice,
} from "./pricing";

export type CartLineStatus =
  | "ok"
  | "insufficient"
  | "out_of_stock"
  | "unavailable"
  | "invalid_price"
  | "verification_failed";

export interface ResolvedCartLine {
  item: CartItem;
  status: CartLineStatus;
  eligible: boolean;
  requestedQuantity: number;
  validatedQuantity: number;
  available: number | null;
  product: ProductWithVariants | null;
  variant: ProductVariant | null;
  price: ResolvedPrice | null;
  subtotalCents: number;
}

export interface ResolvedCartSummary {
  lines: ResolvedCartLine[];
  eligibleSubtotalCents: number;
  eligibleItemCount: number;
  hasIssues: boolean;
  verificationFailed: boolean;
}

export function resolveCartAvailability(
  items: readonly CartItem[],
  products: readonly ProductWithVariants[],
  options?: { verificationFailed?: boolean },
): ResolvedCartSummary {
  const verificationFailed = Boolean(options?.verificationFailed);
  const productMap = new Map(products.map((p) => [p.id, p]));

  const lines: ResolvedCartLine[] = items.map((item) => {
    const requestedQuantity = item.quantity;

    if (verificationFailed) {
      return {
        item,
        status: "verification_failed",
        eligible: false,
        requestedQuantity,
        validatedQuantity: 0,
        available: null,
        product: null,
        variant: null,
        price: null,
        subtotalCents: 0,
      };
    }

    const product = productMap.get(item.productId) ?? null;
    if (!product || product.status !== "active") {
      return {
        item,
        status: "unavailable",
        eligible: false,
        requestedQuantity,
        validatedQuantity: 0,
        available: null,
        product: null,
        variant: null,
        price: null,
        subtotalCents: 0,
      };
    }

    const variant = product.variants.find((v) => v.id === item.variantId) ?? null;
    if (!variant || variant.status !== "active") {
      return {
        item,
        status: "unavailable",
        eligible: false,
        requestedQuantity,
        validatedQuantity: 0,
        available: null,
        product,
        variant: null,
        price: null,
        subtotalCents: 0,
      };
    }

    const price = resolveUnitPrice(product, variant);
    if (!price) {
      return {
        item,
        status: "invalid_price",
        eligible: false,
        requestedQuantity,
        validatedQuantity: 0,
        available: Math.max(0, getAvailable(variant)),
        product,
        variant,
        price: null,
        subtotalCents: 0,
      };
    }

    const available = Math.max(0, getAvailable(variant));
    if (available <= 0) {
      return {
        item,
        status: "out_of_stock",
        eligible: false,
        requestedQuantity,
        validatedQuantity: 0,
        available: 0,
        product,
        variant,
        price,
        subtotalCents: 0,
      };
    }

    if (requestedQuantity > available) {
      return {
        item,
        status: "insufficient",
        eligible: false,
        requestedQuantity,
        validatedQuantity: available,
        available,
        product,
        variant,
        price,
        subtotalCents: calcLineSubtotalCents(price.unitCents, requestedQuantity),
      };
    }

    return {
      item,
      status: "ok",
      eligible: true,
      requestedQuantity,
      validatedQuantity: requestedQuantity,
      available,
      product,
      variant,
      price,
      subtotalCents: calcLineSubtotalCents(price.unitCents, requestedQuantity),
    };
  });

  const eligibleSubtotalCents = calcEligibleSubtotalCents(lines);
  const eligibleItemCount = lines.reduce(
    (sum, line) => (line.eligible ? sum + line.validatedQuantity : sum),
    0,
  );
  const hasIssues = lines.some((line) => !line.eligible);

  return { lines, eligibleSubtotalCents, eligibleItemCount, hasIssues, verificationFailed };
}