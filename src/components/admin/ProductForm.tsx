import { Link, useNavigate, useBlocker } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowUp, Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { storeConfig } from "@/config/store";
import { adminListCategories, adminRemoveFiles, adminSaveProduct } from "@/lib/db/admin.functions";
import type { DbImage, DbProduct, DbVariant } from "@/lib/db/mappers";
import { ensureDefaultVariant, generateVariants, slugify, validatePrices, validateVariants, type VariantDraft } from "@/lib/product-rules";
import { getVariantStockStatus, stockStatusLabel } from "@/lib/stock";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Img = { id?: string | undefined; storage_path: string; alt_text: string; is_primary: boolean; variant_id: string | null; url: string | null; isNew?: boolean };
export interface ProductFormInitial { product: DbProduct; variants: DbVariant[]; images: (DbImage & { url: string | null })[] }

const input = "mt-1 w-full border border-input bg-background px-3 py-2 text-sm";

export function ProductForm({ initial }: { initial?: ProductFormInitial | null }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const save = useServerFn(adminSaveProduct);
  const removeFiles = useServerFn(adminRemoveFiles);
  const listCats = useServerFn(adminListCategories);
  const { data: cats = [] } = useQuery({ queryKey: ["admin-categories"], queryFn: () => listCats() });
  const p = initial?.product;
  const [id] = useState(() => p?.id ?? crypto.randomUUID());
  const [f, setF] = useState({
    name: p?.name ?? "", slug: p?.slug ?? "", sku_base: p?.sku_base ?? "", description: p?.description ?? "",
    category_id: p?.category_id ?? "", brand: p?.brand ?? "", regular_price: p ? String(p.regular_price) : "",
    sale_price: p?.sale_price != null ? String(p.sale_price) : "", track_inventory: p?.track_inventory ?? true,
    default_min_stock: String(p?.default_min_stock ?? 0), featured: p?.featured ?? false,
  });
  const [status, setStatus] = useState<"draft" | "active" | "archived">(p?.status ?? "draft");
  const [variants, setVariants] = useState<VariantDraft[]>(() => (initial?.variants ?? []).map((v) => ({
    id: v.id, sku: v.sku, size: v.size ?? "", color_name: v.color_name ?? "", color_hex: v.color_hex ?? "", price_override: v.price_override != null ? String(v.price_override) : "",
    physical_stock: v.physical_stock, reserved_stock: v.reserved_stock, min_stock: v.min_stock != null ? String(v.min_stock) : "", is_active: v.is_active,
  })));
  const [images, setImages] = useState<Img[]>(() => (initial?.images ?? []).map((i) => ({ id: i.id, storage_path: i.storage_path, alt_text: i.alt_text, is_primary: i.is_primary, variant_id: i.variant_id, url: i.url })));
  const [sizesText, setSizesText] = useState("");
  const [colorsText, setColorsText] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useBlocker({ shouldBlockFn: () => dirty && !busy && !confirm("Há alterações não salvas. Deseja sair mesmo assim?"), enableBeforeUnload: () => dirty });

  const upd = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); setDirty(true); };
  const updV = (i: number, patch: Partial<VariantDraft>) => { setVariants((vs) => vs.map((v, j) => (j === i ? { ...v, ...patch } : v))); setDirty(true); };
  const minDefault = Number(f.default_min_stock) || 0;

  async function onFiles(files: FileList | null) {
    if (!files) return;
    for (const file of Array.from(files)) {
      if (!storeConfig.imageTypes.includes(file.type)) { toast.error(`${file.name}: use JPG, PNG ou WebP.`); continue; }
      if (file.size > storeConfig.imageMaxBytes) { toast.error(`${file.name}: arquivo maior que ${storeConfig.imageMaxBytes / 1024 / 1024} MB.`); continue; }
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg";
      const path = `${id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
      if (error) { toast.error(`Falha ao enviar ${file.name}.`); continue; }
      setImages((imgs) => [...imgs, { storage_path: path, alt_text: f.name, is_primary: imgs.length === 0, variant_id: null, url: URL.createObjectURL(file), isNew: true }]);
      setDirty(true);
    }
  }
  function moveImg(i: number, d: -1 | 1) { setImages((a) => { const b = [...a]; const j = i + d; if (!b[i] || !b[j]) return a; [b[i], b[j]] = [b[j]!, b[i]!]; return b; }); setDirty(true); }
  function removeImg(i: number) { setImages((a) => { const b = a.filter((_, j) => j !== i); if (b.length && !b.some((x) => x.is_primary)) b[0]!.is_primary = true; return b; }); setDirty(true); }

  function gen() {
    const sizes = sizesText.split(",");
    const colors = colorsText.split(",").map((c) => { const [name = "", hex = ""] = c.split(":").map((x) => x.trim()); return { name, hex: /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : "" }; });
    setVariants((vs) => generateVariants(vs, sizes, colors, f.sku_base || slugify(f.name).slice(0, 8).toUpperCase()));
    setDirty(true);
  }

  async function submit(target: "draft" | "active" | "archived") {
    setError(null);
    const regular = Number(f.regular_price.replace(",", "."));
    const sale = f.sale_price.trim() ? Number(f.sale_price.replace(",", ".")) : null;
    const vs = ensureDefaultVariant(variants, f.sku_base || slugify(f.name).toUpperCase());
    const msg = !f.name.trim() ? "Informe o nome do produto." : !f.category_id ? "Escolha uma categoria." : !/^\d+$/.test(f.default_min_stock) ? "Estoque mínimo padrão deve ser um número inteiro maior ou igual a zero." : validatePrices(regular, sale) ?? validateVariants(vs, target);
    if (msg) { setError(msg); toast.error(msg); return; }
    setBusy(true);
    try {
      const res = await save({ data: {
        id, name: f.name.trim(), slug: f.slug || slugify(f.name), sku_base: f.sku_base.trim(), description: f.description, category_id: f.category_id,
        brand: f.brand, regular_price: regular, sale_price: sale, track_inventory: f.track_inventory, default_min_stock: Number(f.default_min_stock), status: target, featured: f.featured,
        variants: vs.map(({ reserved_stock: _r, physical_stock, ...v }) => ({
          ...v,
          ...(v.id ? {} : { initial_stock: physical_stock }),
        })),
        images: images.map((im, i) => ({ id: im.id, storage_path: im.storage_path, alt_text: im.alt_text, display_order: i, is_primary: im.is_primary, variant_id: im.variant_id })),
      } });
      setDirty(false); setStatus(target);
      toast.success(target === "active" ? "Produto publicado." : "Produto salvo.");
      qc.invalidateQueries({ queryKey: ["admin-products"] }); qc.invalidateQueries({ queryKey: ["admin-product", res.id] }); qc.invalidateQueries({ queryKey: ["admin-stock"] });
      if (!p) navigate({ to: "/admin/produtos/$id", params: { id: res.id } });
    } catch (e) {
      const m = (e as Error).message; setError(m); toast.error(m);
      // Novo produto que falhou: remove fotos recém-enviadas para não deixar arquivos órfãos.
      if (!p) await removeFiles({ data: { paths: images.filter((i) => i.isNew).map((i) => i.storage_path) } }).catch(() => {});
      if (!p) setImages((a) => a.filter((i) => !i.isNew));
    } finally { setBusy(false); }
  }

  const roots = cats.filter((c) => !c.parent_id);
  return (
    <div className="max-w-5xl">
      <h1 className="mb-2 text-4xl">{p ? f.name || "Editar produto" : "Novo produto"}</h1>
      <p className="mb-6 text-sm text-muted-foreground">Situação: {status === "active" ? "Publicado" : status === "draft" ? "Rascunho" : "Arquivado"}</p>
      <Tabs defaultValue="geral">
        <TabsList className="flex h-auto flex-wrap justify-start">
          <TabsTrigger value="geral">Informações gerais</TabsTrigger><TabsTrigger value="precos">Preços</TabsTrigger>
          <TabsTrigger value="imagens">Imagens</TabsTrigger><TabsTrigger value="variacoes">Tamanhos e cores</TabsTrigger>
          <TabsTrigger value="estoque">Estoque</TabsTrigger><TabsTrigger value="publicacao">Publicação</TabsTrigger>
        </TabsList>

        <TabsContent value="geral" className="grid gap-4 pt-4 md:grid-cols-2">
          <label className="text-sm md:col-span-2">Nome*<input className={input} value={f.name} onChange={(e) => upd({ name: e.target.value, ...(p ? {} : { slug: slugify(e.target.value) }) })} /></label>
          <label className="text-sm">Endereço na loja (slug)<input className={input} value={f.slug} onChange={(e) => upd({ slug: slugify(e.target.value) })} /></label>
          <label className="text-sm">SKU principal (opcional)<input className={input} value={f.sku_base} onChange={(e) => upd({ sku_base: e.target.value.toUpperCase() })} /></label>
          <label className="text-sm">Categoria*
            <select className={input} value={f.category_id} onChange={(e) => upd({ category_id: e.target.value })}>
              <option value="">Escolha…</option>
              {roots.map((r) => [<option key={r.id} value={r.id}>{r.name}{r.is_active ? "" : " (inativa)"}</option>,
                ...cats.filter((c) => c.parent_id === r.id).map((c) => <option key={c.id} value={c.id}>{"\u00a0\u00a0↳ "}{c.name}{c.is_active ? "" : " (inativa)"}</option>)])}
            </select>
          </label>
          <label className="text-sm">Marca<input className={input} value={f.brand} onChange={(e) => upd({ brand: e.target.value })} /></label>
          <label className="text-sm md:col-span-2">Descrição<textarea rows={5} className={input} value={f.description} onChange={(e) => upd({ description: e.target.value })} /></label>
        </TabsContent>

        <TabsContent value="precos" className="grid gap-4 pt-4 md:grid-cols-2">
          <label className="text-sm">Preço normal (R$)*<input inputMode="decimal" className={input} value={f.regular_price} onChange={(e) => upd({ regular_price: e.target.value })} placeholder="129,90" /></label>
          <label className="text-sm">Preço promocional (R$, opcional)<input inputMode="decimal" className={input} value={f.sale_price} onChange={(e) => upd({ sale_price: e.target.value })} /></label>
          <p className="text-xs text-muted-foreground md:col-span-2">O preço promocional precisa ser maior que zero e menor que o preço normal. Cada variação pode ter preço próprio na aba "Tamanhos e cores".</p>
        </TabsContent>

        <TabsContent value="imagens" className="space-y-4 pt-4">
          <input type="file" multiple accept={storeConfig.imageTypes.join(",")} onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
          <p className="text-xs text-muted-foreground">JPG, PNG ou WebP, até {storeConfig.imageMaxBytes / 1024 / 1024} MB. Prefira fotos verticais (3:4) já otimizadas para web.</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((im, i) => (
              <div key={im.storage_path} className="space-y-2 border border-border p-3">
                <div className="aspect-[3/4] bg-placeholder">{im.url && <img src={im.url} alt={im.alt_text} className="h-full w-full object-cover" />}</div>
                <input className={input} placeholder="Texto alternativo" value={im.alt_text} onChange={(e) => { setImages((a) => a.map((x, j) => (j === i ? { ...x, alt_text: e.target.value } : x))); setDirty(true); }} />
                <select className={input} value={im.variant_id ?? ""} onChange={(e) => { setImages((a) => a.map((x, j) => (j === i ? { ...x, variant_id: e.target.value || null } : x))); setDirty(true); }}>
                  <option value="">Todas as variações</option>
                  {variants.filter((v) => v.id).map((v) => <option key={v.id} value={v.id}>{[v.color_name, v.size].filter(Boolean).join(" / ") || v.sku}</option>)}
                </select>
                <div className="flex items-center gap-3 text-sm">
                  <button type="button" aria-label="Definir como principal" onClick={() => { setImages((a) => a.map((x, j) => ({ ...x, is_primary: j === i }))); setDirty(true); }} className={im.is_primary ? "text-accent" : ""}><Star className="h-4 w-4" fill={im.is_primary ? "currentColor" : "none"} /></button>
                  <button type="button" aria-label="Mover para a esquerda" onClick={() => moveImg(i, -1)}><ArrowUp className="h-4 w-4 -rotate-90" /></button>
                  <button type="button" aria-label="Mover para a direita" onClick={() => moveImg(i, 1)}><ArrowDown className="h-4 w-4 -rotate-90" /></button>
                  <button type="button" aria-label="Remover" onClick={() => removeImg(i)} className="ml-auto text-destructive"><Trash2 className="h-4 w-4" /></button>
                </div>
                {im.is_primary && <p className="text-xs text-accent">Imagem principal</p>}
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Variações só aparecem na associação depois de o produto ser salvo.</p>
        </TabsContent>

        <TabsContent value="variacoes" className="space-y-4 pt-4">
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <label className="text-sm">Tamanhos (separados por vírgula)<input className={input} value={sizesText} onChange={(e) => setSizesText(e.target.value)} placeholder="P, M, G" /></label>
            <label className="text-sm">Cores (nome:#código, separadas por vírgula)<input className={input} value={colorsText} onChange={(e) => setColorsText(e.target.value)} placeholder="Nude:#d9b8a0, Preto:#222222" /></label>
            <button type="button" onClick={gen} className="border border-border px-4 py-2 text-sm">Gerar combinações</button>
          </div>
          <p className="text-xs text-muted-foreground">Combinações já existentes são mantidas. Sem tamanhos e cores, o produto recebe uma variação única ao salvar.</p>
          <VariantTable variants={variants} updV={updV} mode="attrs" />
        </TabsContent>

        <TabsContent value="estoque" className="space-y-4 pt-4">
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.track_inventory} onChange={(e) => upd({ track_inventory: e.target.checked })} />Controlar estoque</label>
            <label className="text-sm">Estoque mínimo padrão<input inputMode="numeric" className={`${input} w-32`} value={f.default_min_stock} onChange={(e) => upd({ default_min_stock: e.target.value.replace(/\D/g, "") })} /></label>
          </div>
          <VariantTable variants={variants} updV={updV} mode="stock" minDefault={minDefault} />
          <p className="text-xs text-muted-foreground">
            Mínimo vazio usa o mínimo padrão (zero é válido). Para variações já cadastradas, alterações de quantidade devem ser feitas na{" "}
            <Link to="/admin/estoque" className="underline">gestão de estoque</Link>. Novas variações podem receber saldo inicial ao salvar.
          </p>
        </TabsContent>

        <TabsContent value="publicacao" className="space-y-4 pt-4">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.featured} onChange={(e) => upd({ featured: e.target.checked })} />Mostrar nos destaques da página inicial</label>
          <p className="text-sm text-muted-foreground">Rascunhos e arquivados não aparecem na loja.</p>
        </TabsContent>
      </Tabs>

      {error && <p role="alert" className="mt-6 border border-destructive px-4 py-2 text-sm text-destructive">{error}</p>}
      <div className="sticky bottom-0 mt-8 flex flex-wrap gap-3 border-t border-border bg-background py-4">
        <button disabled={busy} onClick={() => submit("draft")} className="border border-border px-5 py-3 text-xs uppercase tracking-widest disabled:opacity-60">Salvar como rascunho</button>
        <button disabled={busy} onClick={() => submit("active")} className="bg-primary px-5 py-3 text-xs uppercase tracking-widest text-primary-foreground disabled:opacity-60">{busy ? "Salvando…" : "Publicar"}</button>
        {dirty && <span className="self-center text-xs text-muted-foreground">Alterações não salvas</span>}
      </div>
    </div>
  );
}

function VariantTable({ variants, updV, mode, minDefault = 0 }: { variants: VariantDraft[]; updV: (i: number, p: Partial<VariantDraft>) => void; mode: "attrs" | "stock"; minDefault?: number }) {
  if (!variants.length) return <p className="py-6 text-sm text-muted-foreground">Nenhuma variação ainda.</p>;
  const cell = "border border-input bg-background px-2 py-1 text-sm";
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b border-border text-left text-xs uppercase tracking-widest text-muted-foreground">
          {mode === "attrs" ? <><th className="py-2">Cor</th><th>Código</th><th>Tamanho</th><th>SKU</th><th>Preço próprio</th><th>Ativa</th></> : <><th className="py-2">Variação</th><th>Físico</th><th>Reservado</th><th>Disponível</th><th>Mínimo</th><th>Situação</th></>}
        </tr></thead>
        <tbody>
          {variants.map((v, i) => {
            const st = getVariantStockStatus({ quantity: v.physical_stock, reserved: v.reserved_stock, minStock: v.min_stock === "" ? null : Number(v.min_stock) }, { defaultMinStock: minDefault });
            return (
              <tr key={v.id ?? i} className={`border-b border-border ${v.is_active ? "" : "opacity-50"}`}>
                {mode === "attrs" ? (<>
                  <td className="py-1 pr-2"><input className={cell} value={v.color_name} onChange={(e) => updV(i, { color_name: e.target.value })} /></td>
                  <td className="pr-2"><input type="color" value={v.color_hex || "#ffffff"} onChange={(e) => updV(i, { color_hex: e.target.value })} /></td>
                  <td className="pr-2"><input className={`${cell} w-20`} value={v.size} onChange={(e) => updV(i, { size: e.target.value })} /></td>
                  <td className="pr-2"><input className={cell} value={v.sku} onChange={(e) => updV(i, { sku: e.target.value.toUpperCase() })} /></td>
                  <td className="pr-2"><input inputMode="decimal" className={`${cell} w-24`} value={v.price_override} onChange={(e) => updV(i, { price_override: e.target.value.replace(",", ".") })} /></td>
                  <td><input type="checkbox" aria-label="Ativa" checked={v.is_active} onChange={(e) => updV(i, { is_active: e.target.checked })} /></td>
                </>) : (<>
                  <td className="py-1 pr-2">{[v.color_name, v.size].filter(Boolean).join(" / ") || "Única"} <span className="text-xs text-muted-foreground">{v.sku}</span></td>
                  <td className="pr-2">
                    {v.id ? (
                      <div className="flex items-center gap-2">
                        <span>{v.physical_stock}</span>
                        <Link to="/admin/estoque" className="text-xs underline text-muted-foreground hover:text-foreground">Movimentar</Link>
                      </div>
                    ) : (
                      <input aria-label="Saldo inicial" title="Saldo inicial da nova variação" inputMode="numeric" className={`${cell} w-20`} value={v.physical_stock} onChange={(e) => updV(i, { physical_stock: Number(e.target.value.replace(/\D/g, "") || 0) })} />
                    )}
                  </td>
                  <td className="text-muted-foreground">{v.reserved_stock}</td>
                  <td>{v.physical_stock - v.reserved_stock}</td>
                  <td className="pr-2"><input inputMode="numeric" placeholder={`padrão (${minDefault})`} className={`${cell} w-28`} value={v.min_stock} onChange={(e) => updV(i, { min_stock: e.target.value.replace(/\D/g, "") })} /></td>
                  <td><span className={st === "normal" ? "" : st === "low_stock" ? "text-accent" : "text-destructive"}>{st === "low_stock" ? "Repor — estoque baixo" : stockStatusLabel[st]}</span></td>
                </>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
