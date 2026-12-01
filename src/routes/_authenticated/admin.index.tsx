import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListProducts } from "@/lib/db/admin.functions";
import { getVariantStockStatus } from "@/lib/stock";

export const Route = createFileRoute("/_authenticated/admin/")({ component: Dashboard });

function Dashboard() {
  const list = useServerFn(adminListProducts);
  const { data = [], isLoading } = useQuery({ queryKey: ["admin-products"], queryFn: () => list() });
  let low = 0, out = 0;
  for (const p of data) for (const v of p.variants) {
    if (!v.is_active || !p.track_inventory) continue;
    const s = getVariantStockStatus({ quantity: v.physical_stock, reserved: v.reserved_stock, minStock: v.min_stock }, { defaultMinStock: p.default_min_stock });
    if (s === "low_stock") low++; else if (s === "out_of_stock") out++;
  }
  const cards = [
    ["Produtos cadastrados", data.length],
    ["Publicados", data.filter((p) => p.status === "active").length],
    ["Rascunhos", data.filter((p) => p.status === "draft").length],
    ["Variações com estoque baixo", low],
    ["Variações esgotadas", out],
  ] as const;
  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl">Resumo</h1>
        <Link to="/admin/estoque" className="border border-border px-4 py-2 text-xs uppercase tracking-widest hover:bg-secondary">Gerenciar estoque</Link>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {cards.map(([l, n]) => (
          <div key={l} className="border border-border p-5">
            <p className="text-xs uppercase tracking-widest text-muted-foreground">{l}</p>
            <p className="mt-2 font-display text-4xl">{isLoading ? "…" : n}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
