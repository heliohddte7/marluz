import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { storeConfig } from "@/config/store";
import {
  addCartItem,
  getCartItemCount,
  getVariantCartQuantity,
  removeCartItem,
  setCartItemQuantity,
  type AddCartResult,
  type CartItem,
  type SetQuantityResult,
} from "@/lib/shop/cart";
import { getCartStorageKey, parseCartPayload, readCart, writeCart } from "@/lib/shop/storage";

interface CartContextValue {
  items: readonly CartItem[];
  hydrated: boolean;
  itemCount: number;
  getVariantQuantity: (variantId: string) => number;
  addItem: (input: { productId: string; variantId: string; quantity: number; maxAvailable: number }) => AddCartResult;
  setQuantity: (variantId: string, quantity: number, maxAvailable?: number) => SetQuantityResult;
  removeItem: (variantId: string) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const source = storeConfig.catalogSource;
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const itemsRef = useRef<CartItem[]>([]);
  const loadedRef = useRef(false);

  useEffect(() => {
    const initial = readCart(source);
    itemsRef.current = initial;
    loadedRef.current = true;
    setItems(initial);
    setHydrated(true);

    const key = getCartStorageKey(source);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key) return;
      const synced = parseCartPayload(event.newValue);
      itemsRef.current = synced;
      setItems(synced);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [source]);

  const commit = useCallback(
    (next: CartItem[]) => {
      itemsRef.current = next;
      setItems(next);
      if (loadedRef.current) writeCart(source, next);
    },
    [source],
  );

  const addItem = useCallback(
    (input: { productId: string; variantId: string; quantity: number; maxAvailable: number }) => {
      const result = addCartItem(itemsRef.current, input);
      if (result.status === "added" || result.status === "clamped") commit(result.items);
      return result;
    },
    [commit],
  );

  const setQuantity = useCallback(
    (variantId: string, quantity: number, maxAvailable?: number) => {
      const result = setCartItemQuantity(itemsRef.current, variantId, quantity, maxAvailable);
      if (result.status === "updated") commit(result.items);
      return result;
    },
    [commit],
  );

  const removeItem = useCallback(
    (variantId: string) => {
      commit(removeCartItem(itemsRef.current, variantId));
    },
    [commit],
  );

  const getVariantQuantity = useCallback(
    (variantId: string) => getVariantCartQuantity(items, variantId),
    [items],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      hydrated,
      itemCount: getCartItemCount(items),
      getVariantQuantity,
      addItem,
      setQuantity,
      removeItem,
    }),
    [items, hydrated, getVariantQuantity, addItem, setQuantity, removeItem],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}