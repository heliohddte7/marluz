import { describe, expect, it } from "vitest";
import type { ProductWithVariants } from "@/types/catalog";
import { addressSchema, contactSchema, validateWith } from "./customer-validation";
import { lookupCep, mergeCepAddress } from "./cep";
import { buildCheckoutPreview, checkoutPreviewInputSchema } from "./checkout-preview";

const product = (over: Partial<ProductWithVariants> = {}): ProductWithVariants => ({
  id: "p1", name: "Sutiã", slug: "s", sku: "S", description: "", categoryId: "c", brand: "", images: [],
  price: 100, salePrice: 80, status: "active", trackStock: true, defaultMinStock: 0, createdAt: "", updatedAt: "",
  variants: [
    { id: "v1", productId: "p1", sku: "S-P", size: "P", color: "Nude", quantity: 5, reserved: 1, status: "active" },
    { id: "v2", productId: "p1", sku: "S-M", size: "M", color: "Nude", price: 90, quantity: 1, reserved: 0, status: "active" },
  ],
  ...over,
});

describe("validação de contato e endereço", () => {
  it("aceita dados válidos e normaliza telefone/CEP", () => {
    const c = validateWith(contactSchema, { fullName: "Maria Souza", email: "m@x.com", phone: "(11) 99577-3060" });
    expect(c.ok && c.data.phone).toBe("11995773060");
    const a = validateWith(addressSchema, { cep: "01001-000", street: "Praça da Sé", number: "1", complement: "", district: "Sé", city: "São Paulo", state: "sp" });
    expect(a.ok && a.data.cep).toBe("01001000");
    expect(a.ok && a.data.state).toBe("SP");
  });
  it("rejeita nome sem sobrenome, e-mail e telefone inválidos", () => {
    const r = validateWith(contactSchema, { fullName: "Maria", email: "x", phone: "123" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["email", "fullName", "phone"]);
  });
  it("rejeita CEP fora de 8 dígitos e UF inexistente", () => {
    const r = validateWith(addressSchema, { cep: "1234", street: "Rua A", number: "1", complement: "", district: "B", city: "C", state: "XX" });
    expect(!r.ok && r.errors["cep"]).toBeTruthy();
    expect(!r.ok && r.errors["state"]).toBeTruthy();
  });
});

describe("CEP", () => {
  const ok = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  it("formato inválido não consulta o serviço", async () => {
    expect(await lookupCep("123", { fetchImpl: () => { throw new Error("não deveria chamar"); } })).toEqual({ status: "invalid" });
  });
  it("CEP inexistente", async () => {
    expect(await lookupCep("99999999", { fetchImpl: ok({ erro: true }) })).toEqual({ status: "not_found" });
  });
  it("indisponibilidade e timeout", async () => {
    expect((await lookupCep("01001000", { fetchImpl: ok({}, 503) })).status).toBe("unavailable");
    const hang = ((_u: string, init?: RequestInit) => new Promise((_r, rej) => init?.signal?.addEventListener("abort", () => rej(new DOMException("x", "AbortError"))))) as unknown as typeof fetch;
    expect((await lookupCep("01001000", { fetchImpl: hang, timeoutMs: 10 })).status).toBe("timeout");
  });
  it("não sobrescreve campo editado manualmente; sinaliza conflito", () => {
    const cur = { street: "Rua corrigida", district: "", city: "", state: "" };
    const { next, conflicts } = mergeCepAddress(cur, { street: "Praça da Sé", district: "Sé", city: "São Paulo", state: "SP" }, new Set(["street"] as const));
    expect(next.street).toBe("Rua corrigida");
    expect(next.city).toBe("São Paulo");
    expect(conflicts).toEqual(["street"]);
  });
});

describe("prévia de checkout no servidor", () => {
  it("descarta preços enviados e limita itens/quantidades", () => {
    const parsed = checkoutPreviewInputSchema.parse({ items: [{ productId: "p1", variantId: "v1", quantity: 1, unitCents: 1 }] });
    expect(parsed.items[0]).toEqual({ productId: "p1", variantId: "v1", quantity: 1 });
    expect(() => checkoutPreviewInputSchema.parse({ items: [{ productId: "p1", variantId: "v1", quantity: 0 }] })).toThrow();
    expect(() => checkoutPreviewInputSchema.parse({ items: [{ productId: "p1", variantId: "v1", quantity: 21 }] })).toThrow();
    expect(() => checkoutPreviewInputSchema.parse({ items: [{ productId: "p1;drop", variantId: "v1", quantity: 1 }] })).toThrow();
    expect(() => checkoutPreviewInputSchema.parse({ items: Array.from({ length: 31 }, (_, i) => ({ productId: "p1", variantId: `v${i}`, quantity: 1 })) })).toThrow();
  });
  it("recalcula preços pela política e exclui pendências do subtotal", () => {
    const r = buildCheckoutPreview({ items: [{ productId: "p1", variantId: "v1", quantity: 2 }, { productId: "p1", variantId: "v2", quantity: 3 }] }, [product()], "demo");
    expect(r.lines[0]).toMatchObject({ status: "ok", unitCents: 8000, subtotalCents: 16000, availableQuantity: null });
    expect(r.lines[1]).toMatchObject({ status: "insufficient", unitCents: 9000, subtotalCents: 0, availableQuantity: 1 });
    expect(r.eligibleSubtotalCents).toBe(16000);
    expect(r.canFinalize).toBe(false);
    expect(r.shippingCents).toBeNull();
  });
  it("produto despublicado ou inexistente fica indisponível", () => {
    const r = buildCheckoutPreview({ items: [{ productId: "p1", variantId: "v1", quantity: 1 }, { productId: "zz", variantId: "zz", quantity: 1 }] }, [product({ status: "draft" })], "demo");
    expect(r.lines.map((l) => l.status)).toEqual(["unavailable", "unavailable"]);
    expect(r.eligibleSubtotalCents).toBe(0);
  });
});
