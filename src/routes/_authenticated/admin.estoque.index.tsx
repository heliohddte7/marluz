import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { adminStockOverview, type StockOverviewItem } from "@/lib/db/admin.functions";
import { getAvailable, getEffectiveMinStock, getVariantStockStatus, stockStatusLabel } from "@/lib/stock";
import { calcShortageToMin, type ManualMovementType } from "@/lib/stock-movements";
import { StockMoveDialog } from "@/components/admin/StockMoveDialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/_authenticated/admin/estoque/")({ component: AdminStockPage });

function AdminStockPage() {
  const load = useServerFn(adminStockOverview);
  const { data, isLoading } = useQuery({ queryKey: ["admin-stock"], queryFn: () => load() });
  const items = data?.items ?? [];
  const categories = data?.categories ?? [];

  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dialog, setDialog] = useState<{ open: boolean; variantId: string | null; type: ManualMovementType }>({
    open: false,
    variantId: null,
    type: "entry",
  });

  const enriched = useMemo(
    () =>
      items.map((item) => {
        const available = getAvailable({ quantity: item.physicalStock, reserved: item.reservedStock });
        const effectiveMin = getEffectiveMinStock({ minStock: item.minStock }, { defaultMinStock: item.defaultMinStock });
        const status = getVariantStockStatus(
          { quantity: item.physicalStock, reserved: item.reservedStock, minStock: item.minStock },
          { defaultMinStock: item.defaultMinStock },
        );
        const shortage = calcShortageToMin(available, effectiveMin);
        return { ...item, available, effectiveMin, status, shortage };
      }),
    [items],
  );

  const summary = useMemo(() => {
    let physical = 0, reserved = 0, available = 0, normal = 0, low = 0, out = 0;
    for (const r of enriched) {
      physical += r.physicalStock;
      reserved += r.reservedStock;
      available += r.available;
      if (!r.isActive || !r.trackInventory) continue;
      if (r.status === "normal") normal++;
      else if (r.status === "low_stock") low++;
      else out++;
    }
    return { physical, reserved, available, normal, low, out };
  }, [enriched]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return enriched.filter((r) => {
      if (cat && r.categoryId !== cat) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (term && !r.productName.toLowerCase().includes(term) && !r.sku.toLowerCase().includes(term)) return false;
      return true;
    });
  }, [enriched, q, cat, statusFilter]);

  const replenishment = useMemo(
    () => enriched.filter((r) => r.isActive && r.trackInventory && (r.status === "low_stock" || r.status === "out_of_stock")),
    [enriched],
  );

  function openMove(type: ManualMovementType, variantId: string | null = null) {
    setDialog({ open: true, variantId, type });
  }

  const cards = [
    ["Unidades físicas", summary.physical],
    ["Unidades disponíveis", summary.available],
    ["Unidades reservadas", summary.reserved],
    ["Variações normais", summary.normal],
    ["Abaixo do mínimo", summary.low],
    ["Esgotadas", summary.out],
  ] as const;

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl">Estoque</h1>
        <div className="flex flex-wrap gap-3">
          <Link to="/admin/estoque/movimentacoes" className="border border-border px-4 py-2 text-xs uppercase tracking-widest hover:bg-secondary">
            Histórico de movimentações
          </Link>
          <button type="button" onClick={() => openMove("entry")} disabled={!items.length}
            className="bg-primary px-4 py-2 text-xs uppercase tracking-widest text-primary-foreground disabled:opacity-50">
            Nova movimentação
          </button>
        </div>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-6">
        {cards.map(([label, value]) => (
          <div key={label} className="border border-border p-4">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">{label}</p>
            <p className="mt-2 font-display text-3xl">{isLoading ? "…" : value}</p>
          </div>
        ))}
      </div>

      <Tabs defaultValue="lista">
        <TabsList>
          <TabsTrigger value="lista">Estoque por variação ({enriched.length})</TabsTrigger>
          <TabsTrigger value="reposicao">Reposição ({replenishment.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="lista" className="space-y-4 pt-4">
          <div className="flex flex-wrap gap-3">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por produto ou SKU…"
              className="w-full max-w-xs border border-input bg-background px-3 py-2 text-sm" />
            <select value={cat} onChange={(e) => setCat(e.target.value)} className="border border-input bg-background px-3 py-2 text-sm">
              <option value="">Todas as categorias</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="border border-input bg-background px-3 py-2 text-sm">
              <option value="all">Todas as situações</option>
              <option value="normal">Disponível</option>
              <option value="low_stock">Estoque baixo</option>
              <option value="out_of_stock">Esgotado</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-widest text-muted-foreground">
                  <th className="py-2">Produto</th><th>SKU</th><th>Tamanho</th><th>Cor</th>
                  <th>Físico</th><th>Reservado</th><th>Disponível</th><th>Mínimo</th><th>Situação</th><th>Ações</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={10} className="py-8 text-center text-muted-foreground">Carregando…</td></tr>
                ) : !filtered.length ? (
                  <tr><td colSpan={10} className="py-8 text-center text-muted-foreground">Nenhuma variação encontrada.</td></tr>
                ) : filtered.map((r) => (
                  <tr key={r.variantId} className={`border-b border-border ${r.isActive ? "" : "opacity-50"}`}>
                    <td className="py-2 pr-3">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-8 shrink-0 bg-placeholder">
                          {r.thumb && <img src={r.thumb} alt={r.productName} className="h-full w-full object-cover" />}
                        </div>
                        <div>
                          <Link to="/admin/produtos/$id" params={{ id: r.productId }} className="font-medium hover:underline">{r.productName}</Link>
                          <p className="text-xs text-muted-foreground">{r.categoryName}{!r.isActive ? " · inativa" : ""}</p>
                        </div>
                      </div>
                    </td>
                    <td className="pr-3 font-mono text-xs">{r.sku}</td>
                    <td className="pr-3">{r.size || "—"}</td>
                    <td className="pr-3">
                      {r.colorName ? (
                        <span className="inline-flex items-center gap-1.5">
                          {r.colorHex && <span className="inline-block h-3 w-3 rounded-full border border-border" style={{ backgroundColor: r.colorHex }} />}
                          {r.colorName}
                        </span>
                      ) : "—"}
                    </td>
                    <td className="pr-3 font-medium">{r.physicalStock}</td>
                    <td className="pr-3 text-muted-foreground">{r.reservedStock}</td>
                    <td className="pr-3 font-medium">{r.available}</td>
                    <td className="pr-3 text-muted-foreground">{r.effectiveMin}</td>
                    <td className="pr-3">
                      <StatusText status={r.status} />
                    </td>
                    <td className="whitespace-nowrap py-2">
                      <div className="flex gap-2 text-xs">
                        <button type="button" onClick={() => openMove("entry", r.variantId)} className="border border-border px-2 py-1 hover:bg-secondary">Entrada</button>
                        <button type="button" onClick={() => openMove("exit", r.variantId)} className="border border-border px-2 py-1 hover:bg-secondary">Saída</button>
                        <button type="button" onClick={() => openMove("adjustment", r.variantId)} className="border border-border px-2 py-1 hover:bg-secondary">Ajuste</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="reposicao" className="space-y-4 pt-4">
          <p className="text-xs text-muted-foreground">
            A quantidade faltante para atingir o mínimo é apenas um indicador informativo e não gera pedido automático de compra.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-widest text-muted-foreground">
                  <th className="py-2">Produto</th><th>Variação</th><th>Disponível</th><th>Mínimo efetivo</th><th>Faltante p/ mínimo</th><th>Situação</th><th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {!replenishment.length ? (
                  <tr><td colSpan={7} className="py-8 text-center text-muted-foreground">Nenhuma variação abaixo do mínimo ou esgotada.</td></tr>
                ) : replenishment.map((r) => (
                  <tr key={r.variantId} className="border-b border-border">
                    <td className="py-2 pr-3 font-medium">{r.productName}</td>
                    <td className="pr-3">{[r.colorName, r.size].filter(Boolean).join(" / ") || "Única"} <span className="font-mono text-xs text-muted-foreground">({r.sku})</span></td>
                    <td className="pr-3 font-medium">{r.available}</td>
                    <td className="pr-3">{r.effectiveMin}</td>
                    <td className="pr-3 font-medium">{r.shortage > 0 ? r.shortage : "—"}</td>
                    <td className="pr-3"><StatusText status={r.status} /></td>
                    <td>
                      <button type="button" onClick={() => openMove("entry", r.variantId)} className="border border-border px-2.5 py-1 text-xs hover:bg-secondary">
                        Registrar entrada
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      <StockMoveDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
        items={items as StockOverviewItem[]}
        initialVariantId={dialog.variantId}
        initialType={dialog.type}
      />
    </div>
  );
}

function StatusText({ status }: { status: "out_of_stock" | "low_stock" | "normal" }) {
  const cls = status === "out_of_stock" ? "text-destructive font-medium" : status === "low_stock" ? "text-accent font-medium" : "text-muted-foreground";
  return <span className={cls}>{stockStatusLabel[status]}</span>;
}