import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adminStockMove, type StockOverviewItem } from "@/lib/db/admin.functions";
import {
  calcAdjustmentDelta,
  movementReasons,
  movementTypeLabel,
  reasonLabel,
  requiresNotes,
  validateStockMove,
  type ManualMovementType,
} from "@/lib/stock-movements";

const input = "mt-1 w-full border border-input bg-background px-3 py-2 text-sm";

export interface StockMoveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: StockOverviewItem[];
  initialVariantId?: string | null;
  initialType?: ManualMovementType;
}

export function StockMoveDialog({ open, onOpenChange, items, initialVariantId, initialType = "entry" }: StockMoveDialogProps) {
  const move = useServerFn(adminStockMove);
  const qc = useQueryClient();
  const [type, setType] = useState<ManualMovementType>(initialType);
  const [variantId, setVariantId] = useState(initialVariantId ?? "");
  const [qtyText, setQtyText] = useState("");
  const [reason, setReason] = useState(movementReasons[initialType][0]!.code);
  const [notes, setNotes] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [operationId, setOperationId] = useState(() => crypto.randomUUID());

  useEffect(() => {
    if (!open) return;
    setType(initialType);
    setVariantId(initialVariantId ?? items[0]?.variantId ?? "");
    setQtyText("");
    setReason(movementReasons[initialType][0]!.code);
    setNotes("");
    setConfirming(false);
    setError(null);
    setOperationId(crypto.randomUUID());
  }, [open, initialType, initialVariantId, items]);

  function changeType(next: ManualMovementType) {
    setType(next);
    setReason(movementReasons[next][0]!.code);
    setQtyText("");
    setConfirming(false);
    setError(null);
    setOperationId(crypto.randomUUID());
  }

  const selected = items.find((i) => i.variantId === variantId) ?? null;
  const parsedQty = qtyText === "" ? Number.NaN : Number(qtyText);
  const currentPhysical = selected?.physicalStock ?? 0;
  const reserved = selected?.reservedStock ?? 0;
  const available = currentPhysical - reserved;

  const delta = Number.isInteger(parsedQty)
    ? type === "entry"
      ? parsedQty
      : type === "exit"
        ? -parsedQty
        : calcAdjustmentDelta(currentPhysical, parsedQty)
    : 0;
  const resulting = currentPhysical + delta;

  function handleReview() {
    setError(null);
    const msg = validateStockMove({
      variantId,
      type,
      quantity: parsedQty,
      reason,
      notes,
      currentPhysical,
      reserved,
    });
    if (msg) {
      setError(msg);
      return;
    }
    setConfirming(true);
  }

  async function handleConfirm() {
    if (busy || !selected) return;
    setBusy(true);
    setError(null);
    try {
      await move({
        data: {
          operationId,
          variantId,
          type,
          quantity: parsedQty,
          reason,
          notes: notes.trim() || undefined,
        },
      });
      toast.success(`${movementTypeLabel[type]} registrada com sucesso.`);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admin-stock"] }),
        qc.invalidateQueries({ queryKey: ["admin-stock-movements"] }),
        qc.invalidateQueries({ queryKey: ["admin-products"] }),
      ]);
      onOpenChange(false);
    } catch (e) {
      const m = (e as Error).message;
      setError(m);
      toast.error(m);
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  const variantLabel = (i: StockOverviewItem) => {
    const attrs = [i.colorName, i.size].filter(Boolean).join(" / ");
    return `${i.productName} — ${attrs || "Única"} (${i.sku})`;
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{movementTypeLabel[type]} de estoque</DialogTitle>
        </DialogHeader>

        {!confirming ? (
          <div className="space-y-4">
            <div className="flex gap-2">
              {(["entry", "exit", "adjustment"] as const).map((t) => (
                <button key={t} type="button" onClick={() => changeType(t)}
                  className={`flex-1 border px-3 py-2 text-xs uppercase tracking-widest ${type === t ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}>
                  {movementTypeLabel[t]}
                </button>
              ))}
            </div>

            <label className="block text-sm">
              Produto e variação*
              <select className={input} value={variantId} onChange={(e) => { setVariantId(e.target.value); setError(null); setOperationId(crypto.randomUUID()); }}>
                <option value="">Escolha…</option>
                {items.map((i) => <option key={i.variantId} value={i.variantId}>{variantLabel(i)}</option>)}
              </select>
            </label>

            {selected && (
              <div className="grid grid-cols-3 gap-2 border border-border bg-secondary/40 p-3 text-xs">
                <div><span className="text-muted-foreground">Físico atual</span><p className="mt-0.5 text-base font-medium">{currentPhysical}</p></div>
                <div><span className="text-muted-foreground">Reservado</span><p className="mt-0.5 text-base font-medium">{reserved}</p></div>
                <div><span className="text-muted-foreground">Disponível</span><p className="mt-0.5 text-base font-medium">{available}</p></div>
              </div>
            )}

            <label className="block text-sm">
              {type === "adjustment" ? "Quantidade física conferida*" : "Quantidade*"}
              <input inputMode="numeric" className={input} value={qtyText}
                onChange={(e) => { setQtyText(e.target.value.replace(/\D/g, "")); setError(null); setOperationId(crypto.randomUUID()); }}
                placeholder={type === "adjustment" ? String(currentPhysical) : "Ex.: 10"} />
            </label>

            {selected && type === "adjustment" && qtyText !== "" && Number.isInteger(parsedQty) && (
              <p className="text-xs text-muted-foreground">
                Diferença calculada: <strong className={delta > 0 ? "text-foreground" : delta < 0 ? "text-destructive" : ""}>{delta > 0 ? `+${delta}` : delta}</strong>
              </p>
            )}

            <label className="block text-sm">
              Motivo*
              <select className={input} value={reason} onChange={(e) => { setReason(e.target.value); setError(null); setOperationId(crypto.randomUUID()); }}>
                {movementReasons[type].map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
              </select>
            </label>

            <label className="block text-sm">
              Observações{requiresNotes(type, reason) ? "*" : " (opcional)"}
              <textarea rows={3} className={input} value={notes} onChange={(e) => { setNotes(e.target.value); setError(null); setOperationId(crypto.randomUUID()); }} placeholder="Detalhes da operação, nota fiscal ou conferência…" />
            </label>

            {error && <p role="alert" className="border border-destructive px-3 py-2 text-xs text-destructive">{error}</p>}

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => onOpenChange(false)} className="border border-border px-4 py-2 text-xs uppercase tracking-widest">Cancelar</button>
              <button type="button" onClick={handleReview} className="bg-primary px-5 py-2 text-xs uppercase tracking-widest text-primary-foreground">Revisar</button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">Confirme os dados antes de gravar. O histórico não poderá ser apagado ou editado.</p>
            <dl className="space-y-2 border border-border p-4 text-sm">
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Operação</dt><dd className="font-medium">{movementTypeLabel[type]}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Variação</dt><dd className="text-right font-medium">{selected ? variantLabel(selected) : "—"}</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Saldo físico</dt><dd className="font-medium">{currentPhysical} → {resulting} ({delta > 0 ? `+${delta}` : delta})</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Motivo</dt><dd>{reasonLabel(reason)}</dd></div>
              {notes.trim() && <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Observações</dt><dd className="text-right">{notes.trim()}</dd></div>}
            </dl>

            {error && <p role="alert" className="border border-destructive px-3 py-2 text-xs text-destructive">{error}</p>}

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="border border-border px-4 py-2 text-xs uppercase tracking-widest disabled:opacity-60">Voltar</button>
              <button type="button" disabled={busy} onClick={handleConfirm} className="bg-primary px-5 py-2 text-xs uppercase tracking-widest text-primary-foreground disabled:opacity-60">
                {busy ? "Registrando…" : "Confirmar movimentação"}
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}