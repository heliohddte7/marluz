import { describe, expect, it } from "vitest";
import {
  addCartItem,
  getCartItemCount,
  removeCartItem,
  setCartItemQuantity,
  type CartItem,
} from "./cart";

describe("cart", () => {
  it("starts empty with count 0", () => {
    expect(getCartItemCount([])).toBe(0);
  });

  it("adds a valid product variant and keeps different variants separate", () => {
    const r1 = addCartItem([], { productId: "p1", variantId: "v1", quantity: 1, maxAvailable: 5, now: "t1" });
    expect(r1.status).toBe("added");
    expect(r1.items).toHaveLength(1);

    const r2 = addCartItem(r1.items, { productId: "p1", variantId: "v2", quantity: 2, maxAvailable: 5, now: "t2" });
    expect(r2.status).toBe("added");
    expect(r2.items).toHaveLength(2);
    expect(getCartItemCount(r2.items)).toBe(3);
  });

  it("sums quantity when adding the same variant and clamps at available stock", () => {
    const r1 = addCartItem([], { productId: "p1", variantId: "v1", quantity: 2, maxAvailable: 4, now: "t1" });
    const r2 = addCartItem(r1.items, { productId: "p1", variantId: "v1", quantity: 1, maxAvailable: 4 });
    expect(r2.status).toBe("added");
    expect(r2.items[0]?.quantity).toBe(3);

    const r3 = addCartItem(r2.items, { productId: "p1", variantId: "v1", quantity: 5, maxAvailable: 4 });
    expect(r3.status).toBe("clamped");
    expect(r3.addedQuantity).toBe(1);
    expect(r3.items[0]?.quantity).toBe(4);

    const r4 = addCartItem(r3.items, { productId: "p1", variantId: "v1", quantity: 1, maxAvailable: 4 });
    expect(r4.status).toBe("limit_reached");
    expect(r4.addedQuantity).toBe(0);
  });

  it("rejects zero, negative, non-integer quantities and out-of-stock variants", () => {
    expect(addCartItem([], { productId: "p1", variantId: "v1", quantity: 0, maxAvailable: 5 }).status).toBe("invalid_quantity");
    expect(addCartItem([], { productId: "p1", variantId: "v1", quantity: -2, maxAvailable: 5 }).status).toBe("invalid_quantity");
    expect(addCartItem([], { productId: "p1", variantId: "v1", quantity: 1.5, maxAvailable: 5 }).status).toBe("invalid_quantity");
    expect(addCartItem([], { productId: "p1", variantId: "v1", quantity: 1, maxAvailable: 0 }).status).toBe("out_of_stock");
  });

  it("updates and removes quantities safely", () => {
    const initial: CartItem[] = [{ productId: "p1", variantId: "v1", quantity: 2, addedAt: "t1" }];
    const inc = setCartItemQuantity(initial, "v1", 3, 5);
    expect(inc.status).toBe("updated");
    expect(inc.items[0]?.quantity).toBe(3);

    const dec = setCartItemQuantity(inc.items, "v1", 1, 5);
    expect(dec.status).toBe("updated");
    expect(dec.items[0]?.quantity).toBe(1);

    expect(setCartItemQuantity(dec.items, "v1", 0, 5).status).toBe("invalid_quantity");
    expect(setCartItemQuantity(dec.items, "v1", 6, 5).status).toBe("exceeds_available");
    expect(removeCartItem(dec.items, "v1")).toEqual([]);
  });
});