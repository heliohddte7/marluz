/**
 * Contrato preparatório para a futura etapa de checkout transacional.
 *
 * Regras arquiteturais obrigatórias para implementação futura:
 * - Preços, subtotais e disponibilidades exibidos no navegador NÃO são autoritativos.
 * - O servidor deverá revalidar existência, publicação, atividade da variante,
 *   disponibilidade real (com bloqueio transacional) e recalcular todos os valores
 *   em centavos antes de reservar estoque ou criar qualquer pedido.
 */

export interface CheckoutLineInput {
  productId: string;
  variantId: string;
  quantity: number;
}

export interface CheckoutValidationRequest {
  items: readonly CheckoutLineInput[];
}

export interface CheckoutValidatedLine {
  productId: string;
  variantId: string;
  quantity: number;
  unitCents: number;
  subtotalCents: number;
}

export interface CheckoutValidationResult {
  ok: boolean;
  lines: CheckoutValidatedLine[];
  subtotalCents: number;
  errors: Array<{ variantId: string; code: string; message: string }>;
}

export interface CheckoutValidator {
  validate(request: CheckoutValidationRequest): Promise<CheckoutValidationResult>;
}

// ---- Subetapa 5.1: prévia de checkout (somente leitura, nada é gravado) ----
export const CHECKOUT_MAX_LINES = 30;
export const CHECKOUT_MAX_QTY = 20;

export type CheckoutPreviewStatus = "ok" | "insufficient" | "out_of_stock" | "unavailable" | "invalid_price";

export interface CheckoutPreviewLine {
  productId: string;
  variantId: string;
  name: string;
  sku: string;
  size: string | null;
  color: string | null;
  imageUrl: string | null;
  requestedQuantity: number;
  /** Só informado quando há insuficiência; nenhum outro dado de estoque é exposto. */
  availableQuantity: number | null;
  unitCents: number | null;
  subtotalCents: number;
  status: CheckoutPreviewStatus;
}

export interface CheckoutPreviewResult {
  catalogSource: "demo" | "database";
  lines: CheckoutPreviewLine[];
  eligibleSubtotalCents: number;
  /** Frete ainda não calculado (Subetapa 5.3). */
  shippingCents: null;
  hasIssues: boolean;
  /** Sempre false na 5.1: finalização desabilitada. */
  canFinalize: false;
  computedAt: string;
}
