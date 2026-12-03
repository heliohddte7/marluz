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