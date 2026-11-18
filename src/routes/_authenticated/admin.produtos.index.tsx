import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { adminListCategories, adminListProducts, adminSetStatus } from "@/lib/db/admin.functions";
import { formatPrice } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/produtos/")({ component: Produtos });

const statusLabel = { draft: "Rascunho", active: "Publicado", archived: "Arquivado" } as const;

function Produtos() {
  const list = useServerFn(adminListProducts);
  const cats = useServerFn(adminListCategories);
  const setStatus = useServerFn(adminSetStatus);
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ["admin-products"], queryFn: () => list() });
  const { data: categories = [] } = useQuery({ queryKey: ["admin-categories"], queryFn: () => cats() });
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [st, setSt] = useState("");
  const [sort, setSort] = useState("recentes");
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? "—";

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const r = data.filter((p) => (!cat || p.category_id === cat) && (!st || p.status === st) &&
      (!term || p.name.toLowerCase().includes(term) || (p.sku_base ?? "").toLowerCase().includes(term) || p.variants.some((v) => v.sku.toLowerCase().includes(term))));
    const s = [...r];
    if (sort === "nome") s.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "preco") s.sort((a, b) => Number(a.regular_price) - Number(b.regular_price));
    if (sort === "estoque") s.sort((a, b) => avail(a) - avail(b));
    return s;
  }, [data, q, cat, st, sort]);

  async function change(id: string, status: "draft" | "active" | "archived") {
    try { await setStatus({ data: { id, status } }); toast.success("Situação atualizada."); qc.invalidateQueries({ queryKey: ["admin-products"] }); }
    catch (e) { toast.error((e as Error).message); }
  }
  const sel = "border border-input bg-background px-3 py-2 text-sm";
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-4xl">Produtos</h1>
        <Link to="/admin/produtos/novo" className="bg-primary px-4 py-2 text-xs uppercase tracking-widest text-primary-foreground">Novo produto</Link>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <input placeholder="Buscar por nome ou SKU" value={q} onChange={(e) => setQ(e.target.value)} className={`${sel} min-w-56 flex-1`} />
        <select value={cat} onChange={(e) => setCat(e.target.value)} className={sel}><option value="">Todas as categorias</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select value={st} onChange={(e) => setSt(e.target.value)} className={sel}><option value="">Todas as situações</option><option value="draft">Rascunho</option><option value="active">Publicado</option><option value="archived">Arquivado</option></select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className={sel}><option value="recentes">Mais recentes</option><option value="nome">Nome</option><option value="preco">Preço</option><option value="estoque">Estoque disponível</option></select>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead><tr className="border-b border-border text-left text-xs uppercase tracking-widest text-muted-foreground"><th className="py-2" /><th>Nome</th><th>SKU</th><th>Categoria</th><th>Preço</th><th>Situação</th><th>Disponível</th><th /></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-b border-border">
                <td className="py-2 pr-2">{p.thumb ? <img src={p.thumb} alt="" className="h-12 w-9 object-cover" /> : <div className="h-12 w-9 bg-placeholder" />}</td>
                <td><Link to="/admin/produtos/$id" params={{ id: p.id }} className="hover:underline">{p.name}</Link></td>
                <td className="text-muted-foreground">{p.sku_base ?? "—"}</td>
                <td>{catName(p.category_id)}</td>
                <td>{formatPrice(Number(p.sale_price ?? p.regular_price))}</td>
                <td>{statusLabel[p.status]}</td>
                <td>{p.track_inventory ? avail(p) : "—"}</td>
                <td className="space-x-2 whitespace-nowrap text-right">
                  <Link to="/admin/produtos/$id" params={{ id: p.id }} className="underline">Editar</Link>
                  {p.status !== "active" && <button className="underline" onClick={() => change(p.id, "active")}>Publicar</button>}
                  {p.status === "active" && <button className="underline" onClick={() => change(p.id, "draft")}>Despublicar</button>}
                  {p.status !== "archived" && <button className="underline" onClick={() => confirm("Arquivar este produto?") && change(p.id, "archived")}>Arquivar</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!isLoading && rows.length === 0 && <p className="py-10 text-center text-muted-foreground">Nenhum produto encontrado.</p>}
      </div>
    </div>
  );
}

function avail(p: { variants: { is_active: boolean; physical_stock: number; reserved_stock: number }[] }) {
  return p.variants.filter((v) => v.is_active).reduce((s, v) => s + v.physical_stock - v.reserved_stock, 0);
}
