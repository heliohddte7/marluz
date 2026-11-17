import { describe, expect, it } from "vitest";
import { ensureDefaultVariant, generateVariants, validatePrices, validateVariants, wouldCreateCycle, type VariantDraft } from "./product-rules";

const v = (o: Partial<VariantDraft> = {}): VariantDraft => ({ sku: "A", size: "P", color_name: "Nude", color_hex: "", price_override: "", physical_stock: 1, reserved_stock: 0, min_stock: "", is_active: true, ...o });

describe("preços", () => {
  it("promoção menor que o preço normal é válida", () => expect(validatePrices(100, 80)).toBeNull());
  it("promoção igual ao preço normal é recusada", () => expect(validatePrices(100, 100)).not.toBeNull());
  it("promoção zero é recusada", () => expect(validatePrices(100, 0)).not.toBeNull());
  it("preço normal zero é recusado", () => expect(validatePrices(0, null)).not.toBeNull());
});

describe("variantes", () => {
  it("SKU repetido é recusado", () => expect(validateVariants([v(), v({ size: "M" })], "draft")).toMatch(/SKU/));
  it("combinação repetida é recusada", () => expect(validateVariants([v(), v({ sku: "B", size: "p", color_name: "nude" })], "draft")).toMatch(/Combinação/));
  it("produto publicado sem variante ativa é recusado", () => expect(validateVariants([v({ is_active: false })], "active")).not.toBeNull());
  it("mínimo zero é aceito", () => expect(validateVariants([v({ min_stock: "0" })], "draft")).toBeNull());
  it("gerar combinações preserva o id das existentes e não duplica", () => {
    const out = generateVariants([v({ id: "x1" })], ["P", "M"], [{ name: "Nude", hex: "" }], "SUT");
    expect(out).toHaveLength(2);
    expect(out[0]?.id).toBe("x1");
  });
  it("produto sem opções recebe variante padrão", () => expect(ensureDefaultVariant([], "base")).toHaveLength(1));
});

describe("categorias", () => {
  it("impede categoria filha de uma descendente", () => {
    const parents = new Map<string, string | null>([["a", null], ["b", "a"], ["c", "b"]]);
    expect(wouldCreateCycle("a", "c", parents)).toBe(true);
    expect(wouldCreateCycle("c", "a", parents)).toBe(false);
  });
});
