import { describe, expect, it } from "vitest";
import { getAvailable, getEffectiveMinStock, getVariantStockStatus } from "./stock";

const product = { defaultMinStock: 3 };

describe("regras de estoque por variante", () => {
  it("disponível = físico − reservado", () => {
    expect(getAvailable({ quantity: 10, reserved: 4 })).toBe(6);
  });
  it("estoque zero é esgotado", () => {
    expect(getVariantStockStatus({ quantity: 0, reserved: 0 }, product)).toBe("out_of_stock");
  });
  it("disponível negativo (reservado > físico) é esgotado", () => {
    expect(getVariantStockStatus({ quantity: 2, reserved: 5 }, product)).toBe("out_of_stock");
  });
  it("exatamente igual ao mínimo é estoque baixo", () => {
    expect(getVariantStockStatus({ quantity: 5, reserved: 2 }, product)).toBe("low_stock");
  });
  it("abaixo do mínimo (e > 0) é estoque baixo", () => {
    expect(getVariantStockStatus({ quantity: 1, reserved: 0 }, product)).toBe("low_stock");
  });
  it("acima do mínimo é normal", () => {
    expect(getVariantStockStatus({ quantity: 4, reserved: 0 }, product)).toBe("normal");
  });
  it("mínimo não definido herda o padrão do produto", () => {
    expect(getEffectiveMinStock({ minStock: undefined }, product)).toBe(3);
    expect(getEffectiveMinStock({ minStock: null }, product)).toBe(3);
  });
  it("mínimo zero na variante substitui o padrão", () => {
    expect(getEffectiveMinStock({ minStock: 0 }, product)).toBe(0);
    expect(getVariantStockStatus({ quantity: 1, reserved: 0, minStock: 0 }, product)).toBe("normal");
  });
  it("variantes do mesmo produto têm status independentes", () => {
    const statuses = [
      { quantity: 10, reserved: 0 },
      { quantity: 3, reserved: 0 },
      { quantity: 0, reserved: 0 },
      { quantity: 3, reserved: 0, minStock: 1 },
    ].map((v) => getVariantStockStatus(v, product));
    expect(statuses).toEqual(["normal", "low_stock", "out_of_stock", "normal"]);
  });
});
