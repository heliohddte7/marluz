import { z } from "zod";
import type { ProductWithVariants } from "@/types/catalog";
import { resolveCartAvailability } from "./availability";
import {
  CHECKOUT_MAX_LINES,
  CHECKOUT_MAX_QTY,
  type CheckoutPreviewLine,
  type CheckoutPreviewResult,
} from "./checkout";

const idSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/, "Identificador inválido.");

/** Entrada aceita pelo servidor: somente identificadores e quantidades. Preços enviados são descartados. */
export const checkoutPreviewInputSchema = z.object({
  items: z
    .array(z.object({ productId: idSchema, variantId: idSchema, quantity: z.number().int().min(1).max(CHECKOUT_MAX_QTY) }).strip())
    .min(1, "Carrinho vazio.")
    .max(CHECKOUT_MAX_LINES, "Itens demais no carrinho.")
    .refine((items) => new Set(items.map((i) => i.variantId)).size === items.length, "Variante repetida."),
});
export type CheckoutPreviewInput = z.infer<typeof checkoutPreviewInputSchema>;

/** Cálculo puro da prévia, a partir do catálogo carregado no servidor. */
export function buildCheckoutPreview(
  input: CheckoutPreviewInput,
  products: readonly ProductWithVariants[],
  catalogSource: "demo" | "database",
  now = new Date(),
): CheckoutPreviewResult {
  const summary = resolveCartAvailability(
    input.items.map((i) => ({ ...i, addedAt: "" })),
    products,
  );
  const lines: CheckoutPreviewLine[] = summary.lines.map((l) => {
    const status = l.status === "verification_failed" ? "unavailable" : l.status;
    const image = l.product?.images.find((img) => img.url) ?? null;
    return {
      productId: l.item.productId,
      variantId: l.item.variantId,
      name: l.product?.name ?? "Produto indisponível",
      sku: l.variant?.sku ?? "",
      size: l.variant?.size || null,
      color: l.variant?.color || null,
      imageUrl: image?.url ?? null,
      requestedQuantity: l.requestedQuantity,
      availableQuantity: status === "insufficient" ? l.available : null,
      unitCents: l.price?.unitCents ?? null,
      subtotalCents: l.eligible ? l.subtotalCents : 0,
      status,
    };
  });
  return {
    catalogSource,
    lines,
    eligibleSubtotalCents: summary.eligibleSubtotalCents,
    shippingCents: null,
    hasIssues: summary.hasIssues,
    canFinalize: false,
    computedAt: now.toISOString(),
  };
}
