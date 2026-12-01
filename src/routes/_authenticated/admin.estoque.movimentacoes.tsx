import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { adminListStockMovements } from "@/lib/db/admin.functions";
import { movementTypeLabel, reasonLabel } from "@/lib/stock-movements";

export const Route = createFileRoute("/_authenticated/admin/estoque/movimentacoes")({ component: StockMovementsPage });

const dateFmt = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

function StockMovementsPage() {
  const load = useServerFn(adminListStockMovements);
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [productId, setProductId] = useState("");
  const [type, setType] = useState("");
  const [performedBy, setPerformedBy] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["admin-stock-movements", page, from, to, productId, type, performedBy],
    queryFn: () =>
      load({
        data: {
          page,
          pageSize: 50,
          ...(from ? { from } : {}),
          ...(to ? { to } : {}),
          ...(productId ? { productId } : {}),
          ...(type ? { type } : {}),
          ...(performedBy ? { performedBy } : {}),
        },
      }),
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const pageSize = data?.pageSize ?? 50;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function resetPage<T>(setter: (v: T) => void) {
    return (v: T) => {
      setter(v);
      setPage(1);
    };
  }

  const ctrl = "border border-input bg-background px-3 py-2 text-sm";

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl">Movimentações de estoque</h1>
        <Link to="/admin/estoque" className="border border-border px-4 py-2 text-xs uppercase tracking-widest hover:bg-secondary">
          Voltar ao estoque
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap gap-3">
        <label className="text-xs text-muted-foreground">
          De
          <input type="date" value={from} onChange={(e) => resetPage(setFrom)(e.target.value)} className={`mt-1 block ${ctrl}`} />
        </label>
        <label className="text-xs text-muted-foreground">
          Até
          <input type="date" value={to} onChange={(e) => resetPage(setTo)(e.target.value)} className={`mt-1 block ${ctrl}`} />
        </label>
        <label className="text-xs text-muted-foreground">
          Produto
          <select value={productId} onChange={(e) => resetPage(setProductId)(e.target.value)} className={`mt-1 block ${ctrl}`}>
            <option value="">Todos os produtos</option>
            {(data?.products ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          Tipo
          <select value={type} onChange={(e) => resetPage(setType)(e.target.value)} className={`mt-1 block ${ctrl}`}>
            <option value="">Todos os tipos</option>
            <option value="opening_balance">Saldo inicial</option>
            <option value="entry">Entrada</option>
            <option value="exit">Saída</option>
            <option value="adjustment">Ajuste</option>
          </select>
        </label>
        <label className="text-xs text-muted-foreground">
          Responsável
          <select value={performedBy} onChange={(e) => resetPage(setPerformedBy)(e.target.value)} className={`mt-1 block ${ctrl}`}>
            <option value="">Todos</option>
            <option value="__system__">Sistema (implantação)</option>
            {(data?.actors ?? []).map((a) => <option key={a.user_id} value={a.user_id}>{a.label}</option>)}
          </select>
        </label>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase tracking-widest text-muted-foreground">
              <th className="py-2">Data e hora</th><th>Produto e variação</th><th>Tipo</th><th>Qtd.</th>
              <th>Anterior</th><th>Resultante</th><th>Motivo</th><th>Responsável</th><th>Observações</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={9} className="py-8 text-center text-muted-foreground">Carregando…</td></tr>
            ) : !items.length ? (
              <tr><td colSpan={9} className="py-8 text-center text-muted-foreground">Nenhuma movimentação encontrada.</td></tr>
            ) : items.map((m) => {
              const attrs = [m.color_snapshot, m.size_snapshot].filter(Boolean).join(" / ");
              return (
                <tr key={m.id} className="border-b border-border align-top">
                  <td className="whitespace-nowrap py-2 pr-3 text-xs text-muted-foreground">{dateFmt.format(new Date(m.created_at))}</td>
                  <td className="py-2 pr-3">
                    <p className="font-medium">{m.product_name_snapshot}</p>
                    <p className="text-xs text-muted-foreground">{attrs || "Única"} · <span className="font-mono">{m.sku_snapshot}</span></p>
                  </td>
                  <td className="whitespace-nowrap py-2 pr-3">{movementTypeLabel[m.movement_type]}</td>
                  <td className={`whitespace-nowrap py-2 pr-3 font-medium ${m.quantity_delta < 0 ? "text-destructive" : ""}`}>
                    {m.quantity_delta > 0 ? `+${m.quantity_delta}` : m.quantity_delta}
                  </td>
                  <td className="py-2 pr-3 text-muted-foreground">{m.previous_stock}</td>
                  <td className="py-2 pr-3 font-medium">{m.resulting_stock}</td>
                  <td className="py-2 pr-3">{reasonLabel(m.reason)}</td>
                  <td className="py-2 pr-3 text-xs">{m.actor_label}</td>
                  <td className="max-w-xs py-2 text-xs text-muted-foreground">{m.notes || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-muted-foreground">
        <span>{total} registro(s) · Página {page} de {totalPages}</span>
        <div className="flex gap-2">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="border border-border px-3 py-1.5 uppercase tracking-widest disabled:opacity-40">Anterior</button>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="border border-border px-3 py-1.5 uppercase tracking-widest disabled:opacity-40">Próxima</button>
        </div>
      </div>
    </div>
  );
}