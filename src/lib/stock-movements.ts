// Tipos, rótulos e regras puras de exibição/validação de movimentações de estoque.
// As regras definitivas (saldo, reserva, concorrência e idempotência) são aplicadas no banco.

export type StockMovementType = "opening_balance" | "entry" | "exit" | "adjustment";
export type ManualMovementType = "entry" | "exit" | "adjustment";

export interface ReasonOption {
  code: string;
  label: string;
  requiresNotes?: boolean;
}

export const movementTypeLabel: Record<StockMovementType, string> = {
  opening_balance: "Saldo inicial",
  entry: "Entrada",
  exit: "Saída",
  adjustment: "Ajuste",
};

export const movementReasons: Record<ManualMovementType, readonly ReasonOption[]> = {
  entry: [
    { code: "receipt", label: "Recebimento de mercadoria" },
    { code: "customer_return", label: "Devolução ao estoque" },
    { code: "other_entry", label: "Outro motivo justificado", requiresNotes: true },
  ],
  exit: [
    { code: "loss", label: "Perda" },
    { code: "damage", label: "Avaria" },
    { code: "sample_internal", label: "Amostra ou uso interno" },
    { code: "other_exit", label: "Outra retirada justificada", requiresNotes: true },
  ],
  adjustment: [
    { code: "physical_count", label: "Inventário físico" },
    { code: "discrepancy_fix", label: "Correção de divergência" },
  ],
};

const allReasonLabels: Record<string, string> = {
  opening_balance: "Saldo inicial",
  ...Object.fromEntries(
    Object.values(movementReasons)
      .flat()
      .map((r) => [r.code, r.label]),
  ),
};

export function reasonLabel(code: string): string {
  return allReasonLabels[code] ?? code;
}

export function requiresNotes(type: ManualMovementType, reason: string): boolean {
  return movementReasons[type].some((r) => r.code === reason && r.requiresNotes);
}

export function calcAdjustmentDelta(currentPhysical: number, countedPhysical: number): number {
  return countedPhysical - currentPhysical;
}

/** Quantidade faltante para atingir o mínimo efetivo (apenas indicativo). */
export function calcShortageToMin(available: number, effectiveMin: number): number {
  if (effectiveMin <= 0) return 0;
  return Math.max(0, effectiveMin - available);
}

export interface StockMoveDraft {
  variantId: string;
  type: ManualMovementType;
  quantity: number; // para adjustment: quantidade física conferida
  reason: string;
  notes: string;
  currentPhysical: number;
  reserved: number;
}

export function validateStockMove(d: StockMoveDraft): string | null {
  if (!d.variantId) return "Selecione uma variação.";
  if (!Number.isInteger(d.quantity)) return "Informe uma quantidade inteira.";
  if (!movementReasons[d.type].some((r) => r.code === d.reason)) return "Escolha um motivo válido.";
  if (requiresNotes(d.type, d.reason) && !d.notes.trim()) return "Informe uma observação para este motivo.";

  if (d.type === "entry") {
    if (d.quantity <= 0) return "A quantidade de entrada deve ser maior que zero.";
    return null;
  }
  if (d.type === "exit") {
    if (d.quantity <= 0) return "A quantidade de saída deve ser maior que zero.";
    const resulting = d.currentPhysical - d.quantity;
    if (resulting < 0) return "Saída superior ao estoque físico atual.";
    if (resulting < d.reserved) return `O estoque físico não pode ficar abaixo do reservado (${d.reserved}).`;
    return null;
  }
  // adjustment
  if (d.quantity < 0) return "A quantidade física conferida não pode ser negativa.";
  if (d.quantity === d.currentPhysical) return "A quantidade conferida é igual ao estoque físico atual.";
  if (d.quantity < d.reserved) return `O estoque físico não pode ficar abaixo do reservado (${d.reserved}).`;
  return null;
}

export function friendlyStockError(msg: string): string {
  if (/STOCK_OP_CONFLICT/.test(msg)) return "Identificador de operação já utilizado com outros dados. Reabra a janela para tentar novamente.";
  if (/STOCK_NEGATIVE/.test(msg)) return "A operação deixaria o estoque físico negativo.";
  if (/STOCK_BELOW_RESERVED/.test(msg)) return "O estoque físico resultante não pode ficar abaixo da quantidade reservada.";
  if (/STOCK_NO_CHANGE/.test(msg)) return "A quantidade conferida é igual ao estoque físico atual.";
  if (/STOCK_NOTES_REQUIRED/.test(msg)) return "Informe uma observação para o motivo selecionado.";
  if (/STOCK_VARIANT_NOT_FOUND/.test(msg)) return "Variação não encontrada.";
  if (/STOCK_INVALID_QTY/.test(msg)) return "Informe uma quantidade inteira válida.";
  if (/STOCK_INVALID_REASON/.test(msg)) return "Motivo inválido para este tipo de movimentação.";
  if (/STOCK_OPENING_DUPLICATE/.test(msg)) return "Esta variação já possui saldo inicial registrado.";
  if (/STOCK_OPENING_RESTRICTED/.test(msg)) return "Saldo inicial só pode ser registrado na criação da variação.";
  if (/STOCK_IMMUTABLE/.test(msg)) return "O histórico de movimentações é imutável.";
  if (/STOCK_DIRECT_WRITE/.test(msg)) return "Alteração direta de estoque não permitida; utilize a tela de movimentações.";
  return msg;
}