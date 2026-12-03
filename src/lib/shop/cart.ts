export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
  addedAt: string;
}

export type AddCartResult =
  | { status: "added"; items: CartItem[]; addedQuantity: number; available: number }
  | { status: "clamped"; items: CartItem[]; addedQuantity: number; available: number }
  | { status: "limit_reached"; items: CartItem[]; addedQuantity: 0; available: number }
  | { status: "out_of_stock"; items: CartItem[]; addedQuantity: 0; available: 0 }
  | { status: "invalid_quantity"; items: CartItem[]; addedQuantity: 0 };

export type SetQuantityResult =
  | { status: "updated"; items: CartItem[] }
  | { status: "exceeds_available"; items: CartItem[]; available: number }
  | { status: "invalid_quantity"; items: CartItem[] }
  | { status: "not_found"; items: CartItem[] };

export function isValidQuantity(qty: number): boolean {
  return Number.isInteger(qty) && qty >= 1;
}

export function getCartItemCount(items: readonly CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export function getVariantCartQuantity(items: readonly CartItem[], variantId: string): number {
  return items.find((item) => item.variantId === variantId)?.quantity ?? 0;
}

export function addCartItem(
  items: readonly CartItem[],
  input: {
    productId: string;
    variantId: string;
    quantity: number;
    maxAvailable: number;
    now?: string;
  },
): AddCartResult {
  if (!isValidQuantity(input.quantity)) {
    return { status: "invalid_quantity", items: [...items], addedQuantity: 0 };
  }
  const available = Math.max(0, Math.floor(input.maxAvailable));
  if (available <= 0) {
    return { status: "out_of_stock", items: [...items], addedQuantity: 0, available: 0 };
  }

  const existing = items.find((i) => i.variantId === input.variantId);
  const currentQty = existing?.quantity ?? 0;
  const targetQty = Math.min(currentQty + input.quantity, available);
  const addedQuantity = targetQty - currentQty;

  if (addedQuantity <= 0) {
    return { status: "limit_reached", items: [...items], addedQuantity: 0, available };
  }

  const next: CartItem[] = existing
    ? items.map((i) => (i.variantId === input.variantId ? { ...i, quantity: targetQty } : i))
    : [
        ...items,
        {
          productId: input.productId,
          variantId: input.variantId,
          quantity: targetQty,
          addedAt: input.now ?? new Date().toISOString(),
        },
      ];

  const status = addedQuantity < input.quantity ? "clamped" : "added";
  return { status, items: next, addedQuantity, available };
}

export function setCartItemQuantity(
  items: readonly CartItem[],
  variantId: string,
  quantity: number,
  maxAvailable?: number,
): SetQuantityResult {
  if (!isValidQuantity(quantity)) {
    return { status: "invalid_quantity", items: [...items] };
  }
  if (!items.some((i) => i.variantId === variantId)) {
    return { status: "not_found", items: [...items] };
  }
  if (maxAvailable !== undefined && quantity > maxAvailable) {
    return { status: "exceeds_available", items: [...items], available: Math.max(0, maxAvailable) };
  }
  return {
    status: "updated",
    items: items.map((i) => (i.variantId === variantId ? { ...i, quantity } : i)),
  };
}

export function removeCartItem(items: readonly CartItem[], variantId: string): CartItem[] {
  return items.filter((i) => i.variantId !== variantId);
}