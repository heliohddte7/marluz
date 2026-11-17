// Regras puras do cadastro de produtos (validação de formulário).
// O banco aplica as mesmas regras de forma definitiva (CHECKs, índices únicos e gatilhos).

export interface VariantDraft {
  id?: string | undefined;
  sku: string;
  size: string;
  color_name: string;
  color_hex: string;
  price_override: string;
  physical_stock: number;
  reserved_stock: number;
  min_stock: string; // "" = herda o mínimo padrão
  is_active: boolean;
}

export function validatePrices(regular: number, sale: number | null): string | null {
  if (!Number.isFinite(regular) || regular <= 0) return "Informe um preço normal maior que zero.";
  if (sale !== null) {
    if (!Number.isFinite(sale) || sale <= 0) return "O preço promocional deve ser maior que zero.";
    if (sale >= regular) return "O preço promocional deve ser menor que o preço normal.";
  }
  return null;
}

export const comboKey = (size: string, color: string) => `${size.trim().toLowerCase()}|${color.trim().toLowerCase()}`;

export function slugify(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** Gera combinações tamanho×cor, preservando variantes existentes (mesmo id) e sem duplicar. */
export function generateVariants(existing: VariantDraft[], sizes: string[], colors: { name: string; hex: string }[], skuBase: string): VariantDraft[] {
  const s = sizes.map((x) => x.trim()).filter(Boolean);
  const c = colors.filter((x) => x.name.trim());
  const combos: { size: string; color: { name: string; hex: string } }[] = [];
  for (const color of c.length ? c : [{ name: "", hex: "" }]) for (const size of s.length ? s : [""]) combos.push({ size, color });
  const byKey = new Map(existing.map((v) => [comboKey(v.size, v.color_name), v]));
  const out = [...existing];
  for (const { size, color } of combos) {
    if (byKey.has(comboKey(size, color.name))) continue;
    const parts = [skuBase || "SKU", color.name.slice(0, 3).toUpperCase(), size.toUpperCase()].filter(Boolean);
    const v: VariantDraft = { sku: slugify(parts.join("-")).toUpperCase(), size, color_name: color.name, color_hex: color.hex, price_override: "", physical_stock: 0, reserved_stock: 0, min_stock: "", is_active: true };
    byKey.set(comboKey(size, color.name), v);
    out.push(v);
  }
  return out;
}

export function validateVariants(variants: VariantDraft[], status: "draft" | "active" | "archived"): string | null {
  const active = variants.filter((v) => v.is_active);
  if (status === "active" && active.length === 0) return "Um produto publicado precisa de ao menos uma variação ativa.";
  const skus = new Set<string>();
  const combos = new Set<string>();
  for (const v of variants) {
    if (!v.sku.trim()) return "Toda variação precisa de um SKU.";
    const k = v.sku.trim().toUpperCase();
    if (skus.has(k)) return `SKU repetido: ${v.sku}.`;
    skus.add(k);
    const ck = comboKey(v.size, v.color_name);
    if (combos.has(ck)) return `Combinação repetida: ${v.size || "sem tamanho"} / ${v.color_name || "sem cor"}.`;
    combos.add(ck);
    if (!Number.isInteger(v.physical_stock) || v.physical_stock < 0) return "Estoque físico deve ser um número inteiro maior ou igual a zero.";
    if (v.min_stock !== "" && (!/^\d+$/.test(v.min_stock))) return "Estoque mínimo deve ser um número inteiro maior ou igual a zero.";
    if (v.price_override !== "" && !(Number(v.price_override) > 0)) return "Preço da variação deve ser maior que zero.";
  }
  return null;
}

/** Produto sem tamanho/cor recebe uma variante padrão. */
export function ensureDefaultVariant(variants: VariantDraft[], skuBase: string): VariantDraft[] {
  if (variants.length) return variants;
  return [{ sku: (skuBase || "PADRAO").toUpperCase(), size: "", color_name: "", color_hex: "", price_override: "", physical_stock: 0, reserved_stock: 0, min_stock: "", is_active: true }];
}

/** Detecta ciclo: true se `parentId` for a própria categoria ou descendente dela. */
export function wouldCreateCycle(categoryId: string, parentId: string | null, parents: Map<string, string | null>): boolean {
  let cur = parentId;
  let guard = 0;
  while (cur && guard++ < 100) {
    if (cur === categoryId) return true;
    cur = parents.get(cur) ?? null;
  }
  return false;
}
