import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { adminDeleteCategory, adminListCategories, adminSaveCategory } from "@/lib/db/admin.functions";
import { slugify, wouldCreateCycle } from "@/lib/product-rules";

export const Route = createFileRoute("/_authenticated/admin/categorias")({ component: Categorias });

type Cat = Awaited<ReturnType<typeof adminListCategories>>[number];
type Draft = { id?: string | undefined; name: string; slug: string; description: string; parent_id: string | null; display_order: number; is_active: boolean };
const empty: Draft = { name: "", slug: "", description: "", parent_id: null, display_order: 0, is_active: true };

function Categorias() {
  const list = useServerFn(adminListCategories);
  const save = useServerFn(adminSaveCategory);
  const del = useServerFn(adminDeleteCategory);
  const qc = useQueryClient();
  const { data: cats = [] } = useQuery({ queryKey: ["admin-categories"], queryFn: () => list() });
  const [edit, setEdit] = useState<Draft | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-categories"] });

  async function run(fn: () => Promise<unknown>, ok: string) {
    try { await fn(); toast.success(ok); refresh(); return true; } catch (e) { toast.error((e as Error).message); return false; }
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return undefined;
    if (!edit.name.trim()) return toast.error("Informe o nome.");
    const slug = edit.slug || slugify(edit.name);
    if (edit.id && wouldCreateCycle(edit.id, edit.parent_id, new Map(cats.map((c) => [c.id, c.parent_id])))) return toast.error("Uma categoria não pode ficar dentro dela mesma ou de uma subcategoria sua.");
    if (await run(() => save({ data: { ...edit, slug } }), "Categoria salva.")) setEdit(null);
    return undefined;
  }
  function move(c: Cat, dir: -1 | 1) {
    const siblings = cats.filter((x) => x.parent_id === c.parent_id).sort((a, b) => a.display_order - b.display_order);
    const i = siblings.findIndex((x) => x.id === c.id);
    const other = siblings[i + dir];
    if (!other) return;
    const base = { name: "", slug: "", description: "", parent_id: null, display_order: 0, is_active: true };
    void run(async () => {
      await save({ data: { ...base, ...pick(c), display_order: i + dir } });
      await save({ data: { ...base, ...pick(other), display_order: i } });
    }, "Ordem atualizada.");
  }
  const pick = (c: Cat): Draft => ({ id: c.id, name: c.name, slug: c.slug, description: c.description ?? "", parent_id: c.parent_id, display_order: c.display_order, is_active: c.is_active });
  const tree = (parent: string | null, depth: number): React.ReactNode[] =>
    cats.filter((c) => c.parent_id === parent).sort((a, b) => a.display_order - b.display_order).flatMap((c) => [
      <tr key={c.id} className="border-b border-border">
        <td className="py-2" style={{ paddingLeft: depth * 24 }}>{depth > 0 && "↳ "}{c.name}</td>
        <td className="text-muted-foreground">{c.product_count}</td>
        <td>{c.is_active ? "Ativa" : <span className="text-muted-foreground">Inativa</span>}</td>
        <td className="space-x-2 whitespace-nowrap text-right">
          <button aria-label="Subir" onClick={() => move(c, -1)}><ArrowUp className="inline h-4 w-4" /></button>
          <button aria-label="Descer" onClick={() => move(c, 1)}><ArrowDown className="inline h-4 w-4" /></button>
          <button className="underline" onClick={() => setEdit(pick(c))}>Editar</button>
          <button className="underline" onClick={() => setEdit({ ...empty, parent_id: c.id })}>Subcategoria</button>
          <button className="underline" onClick={() => void run(() => save({ data: { ...pick(c), is_active: !c.is_active } }), c.is_active ? "Categoria desativada." : "Categoria ativada.")}>{c.is_active ? "Desativar" : "Ativar"}</button>
          {c.product_count === 0 && !cats.some((x) => x.parent_id === c.id) && (
            <button className="text-destructive underline" onClick={() => confirm(`Excluir "${c.name}"?`) && void run(() => del({ data: { id: c.id } }), "Categoria excluída.")}>Excluir</button>
          )}
        </td>
      </tr>,
      ...tree(c.id, depth + 1),
    ]);

  return (
    <div>
      <div className="mb-8 flex items-end justify-between">
        <h1 className="text-4xl">Categorias</h1>
        <button onClick={() => setEdit({ ...empty, display_order: cats.length })} className="bg-primary px-4 py-2 text-xs uppercase tracking-widest text-primary-foreground">Nova categoria</button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-border text-left text-xs uppercase tracking-widest text-muted-foreground"><th className="py-2">Nome</th><th>Produtos</th><th>Situação</th><th /></tr></thead>
          <tbody>{tree(null, 0)}</tbody>
        </table>
        {cats.length === 0 && <p className="py-10 text-center text-muted-foreground">Nenhuma categoria cadastrada.</p>}
      </div>
      <p className="mt-4 text-xs text-muted-foreground">Categorias com produtos ou subcategorias não podem ser excluídas; desative-as.</p>
      {edit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-4">
          <form onSubmit={submit} className="w-full max-w-md space-y-3 bg-background p-6">
            <p className="text-2xl">{edit.id ? "Editar categoria" : "Nova categoria"}</p>
            <label className="block text-sm">Nome<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value, slug: edit.id ? edit.slug : slugify(e.target.value) })} className="mt-1 w-full border border-input px-3 py-2" /></label>
            <label className="block text-sm">Endereço (slug)<input value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: slugify(e.target.value) })} className="mt-1 w-full border border-input px-3 py-2" /></label>
            <label className="block text-sm">Descrição<textarea value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} className="mt-1 w-full border border-input px-3 py-2" /></label>
            <label className="block text-sm">Categoria principal
              <select value={edit.parent_id ?? ""} onChange={(e) => setEdit({ ...edit, parent_id: e.target.value || null })} className="mt-1 w-full border border-input px-3 py-2">
                <option value="">— Nenhuma (categoria principal) —</option>
                {cats.filter((c) => c.id !== edit.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.is_active} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} />Ativa</label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEdit(null)} className="border border-border px-4 py-2 text-sm">Cancelar</button>
              <button className="bg-primary px-4 py-2 text-sm text-primary-foreground">Salvar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
