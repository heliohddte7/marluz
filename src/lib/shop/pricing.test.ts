import { describe, expect, it } from "vitest";
import { calcEligibleSubtotalCents, calcLineSubtotalCents, resolveUnitPrice } from "./pricing";

describe("pricing", () => {
  it("prioritizes variant price override over product sale and regular price", () => {
    const res = resolveUnitPrice({ price: 129.9, salePrice: 99.9 }, { price: 149.9 });
    expect(res).toEqual({ unitCents: 14990, compareAtCents: null, source: "variant" });
  });

  it("uses valid product sale price when variant has no override", () => {
    const res = resolveUnitPrice({ price: 129.9, salePrice: 99.9 }, { price: null });
    expect(res).toEqual({ unitCents: 9990, compareAtCents: 12990, source: "sale" });
  });

  it("falls back to regular price when sale price is absent or invalid", () => {
    expect(resolveUnitPrice({ price: 89.9, salePrice: null })).toEqual({
      unitCents: 8990,
      compareAtCents: null,
      source: "regular",
    });
    expect(resolveUnitPrice({ price: 89.9, salePrice: 89.9 })?.source).toBe("regular");
    expect(resolveUnitPrice({ price: 89.9, salePrice: 120 })?.source).toBe("regular");
    expect(resolveUnitPrice({ price: 89.9, salePrice: -10 })?.source).toBe("regular");
  });

  it("returns null for invalid product price", () => {
    expect(resolveUnitPrice({ price: 0, salePrice: null })).toBeNull();
    expect(resolveUnitPrice({ price: -5, salePrice: null })).toBeNull();
    expect(resolveUnitPrice({ price: Number.NaN, salePrice: null })).toBeNull();
  });

  it("calculates exact integer cents subtotals and excludes ineligible lines", () => {
    const line1 = calcLineSubtotalCents(9990, 3);
    const line2 = calcLineSubtotalCents(4990, 2);
    expect(line1).toBe(29970);
    expect(
      calcEligibleSubtotalCents([
        { eligible: true, subtotalCents: line1 },
        { eligible: false, subtotalCents: line2 },
      ]),
    ).toBe(29970);
  });
});