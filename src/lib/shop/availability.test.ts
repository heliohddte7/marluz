import { describe, expect, it } from "vitest";
import type { ProductWithVariants } from "@/types/catalog";
import { resolveCartAvailability } from "./availability";
import type { CartItem } from "./cart";

function makeProduct(overrides: Partial<ProductWithVariants> = {}): ProductWithVariants {
  return {
    id: "p1",
    name: "Sutiã Aurora",
    slug: "sutia-aurora",
    sku: "SUT-AUR",
    description: "Peça teste",
    categoryId: "c1",
    brand: "Mar Luz",
    images: [],
    price: 129.9,
    salePrice: 99.9,
    status: "active",
    trackStock: true,
    defaultMinStock: 5,
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    variants: [
      { id: "v1", productId: "p1", sku: "SUT-NUD-P", size: "P", color: "Nude", quantity: 4, reserved: 1, status: "active" },
      { id: "v2", productId: "p1", sku: "SUT-NUD-G", size: "G", color: "Nude", quantity: 1, reserved: 1, status: "active" },
      { id: "v3", productId: "p1", sku: "SUT-PRT-M", size: "M", color: "Preto", quantity: 5, reserved: 0, status: "inactive" },
    ],
    ...overrides,
  };
}

describe("availability", () => {
  it("keeps requestedQuantity untouched when stock is insufficient and excludes line from eligible subtotal", () => {
    const items: CartItem[] = [
      { productId: "p1", variantId: "v1", quantity: 5, addedAt: "t1" }, // available = 3
    ];
    const res = resolveCartAvailability(items, [makeProduct()]);
    const line = res.lines[0];
    expect(line?.status).toBe("insufficient");
    expect(line?.requestedQuantity).toBe(5);
    expect(line?.validatedQuantity).toBe(3);
    expect(line?.eligible).toBe(false);
    expect(res.eligibleSubtotalCents).toBe(0);
    expect(res.hasIssues).toBe(true);
  });

  it("allows purchase even when available stock is at or below minStock", () => {
    // defaultMinStock is 5, available is 3, requested is 2 -> still ok
    const items: CartItem[] = [{ productId: "p1", variantId: "v1", quantity: 2, addedAt: "t1" }];
    const res = resolveCartAvailability(items, [makeProduct()]);
    expect(res.lines[0]?.status).toBe("ok");
    expect(res.lines[0]?.eligible).toBe(true);
    expect(res.eligibleSubtotalCents).toBe(19980);
  });

  it("flags out_of_stock, unpublished product, inactive variant, and invalid price", () => {
    const items: CartItem[] = [
      { productId: "p1", variantId: "v2", quantity: 1, addedAt: "t1" },
      { productId: "p1", variantId: "v3", quantity: 1, addedAt: "t1" },
      { productId: "p-draft", variantId: "vd", quantity: 1, addedAt: "t1" },
      { productId: "p-bad-price", variantId: "vb", quantity: 1, addedAt: "t1" },
    ];
    const products = [
      makeProduct(),
      makeProduct({ id: "p-draft", status: "draft" }),
      makeProduct({
        id: "p-bad-price",
        price: 0,
        salePrice: null,
        variants: [{ id: "vb", productId: "p-bad-price", sku: "BAD", size: "P", color: "Nude", quantity: 5, reserved: 0, status: "active" }],
      }),
    ];
    const res = resolveCartAvailability(items, products);
    expect(res.lines.map((l) => l.status)).toEqual(["out_of_stock", "unavailable", "unavailable", "invalid_price"]);
    expect(res.eligibleSubtotalCents).toBe(0);
  });

  it("marks verification_failed on catalog error without discarding items", () => {
    const items: CartItem[] = [{ productId: "p1", variantId: "v1", quantity: 2, addedAt: "t1" }];
    const res = resolveCartAvailability(items, [], { verificationFailed: true });
    expect(res.verificationFailed).toBe(true);
    expect(res.lines).toHaveLength(1);
    expect(res.lines[0]?.status).toBe("verification_failed");
    expect(res.lines[0]?.requestedQuantity).toBe(2);
    expect(res.eligibleSubtotalCents).toBe(0);
  });
});