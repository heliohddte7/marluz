import { createServerFn } from "@tanstack/react-start";
import { checkoutPreviewInputSchema } from "./checkout-preview";
import { computeCheckoutPreview } from "./checkout-preview.server";

// Somente leitura: não grava pedido, não reserva estoque, não registra dados pessoais.
export const getCheckoutPreview = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => checkoutPreviewInputSchema.parse(d))
  .handler(async ({ data }) => computeCheckoutPreview(data));
