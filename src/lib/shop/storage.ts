import type { CartItem } from "./cart";
import { isValidQuantity } from "./cart";
import type { FavoriteItem } from "./favorites";

export const STORAGE_VERSION = 1 as const;
export type CatalogSource = "demo" | "database";

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function getCartStorageKey(source: CatalogSource): string {
  return `marluz.cart.v${STORAGE_VERSION}.${source}`;
}

export function getFavoritesStorageKey(source: CatalogSource): string {
  return `marluz.favorites.v${STORAGE_VERSION}.${source}`;
}

function resolveStorage(override?: StorageLike | null): StorageLike | null {
  if (override !== undefined) return override;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

export function parseCartPayload(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return [];
    const record = parsed as Record<string, unknown>;
    if (record["version"] !== STORAGE_VERSION || !Array.isArray(record["items"])) return [];

    const seen = new Set<string>();
    const valid: CartItem[] = [];
    for (const entry of record["items"]) {
      if (!entry || typeof entry !== "object") continue;
      const e = entry as Record<string, unknown>;
      const productId = e["productId"];
      const variantId = e["variantId"];
      const quantity = e["quantity"];
      const addedAt = e["addedAt"];
      if (!isNonEmptyString(productId) || !isNonEmptyString(variantId)) continue;
      if (typeof quantity !== "number" || !isValidQuantity(quantity)) continue;
      if (seen.has(variantId)) continue;
      seen.add(variantId);
      valid.push({
        productId,
        variantId,
        quantity,
        addedAt: isNonEmptyString(addedAt) ? addedAt : "",
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function parseFavoritesPayload(raw: string | null): FavoriteItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return [];
    const record = parsed as Record<string, unknown>;
    if (record["version"] !== STORAGE_VERSION || !Array.isArray(record["items"])) return [];

    const seen = new Set<string>();
    const valid: FavoriteItem[] = [];
    for (const entry of record["items"]) {
      if (!entry || typeof entry !== "object") continue;
      const e = entry as Record<string, unknown>;
      const productId = e["productId"];
      const addedAt = e["addedAt"];
      if (!isNonEmptyString(productId) || seen.has(productId)) continue;
      seen.add(productId);
      valid.push({
        productId,
        addedAt: isNonEmptyString(addedAt) ? addedAt : "",
      });
    }
    return valid;
  } catch {
    return [];
  }
}

export function readCart(source: CatalogSource, storage?: StorageLike | null): CartItem[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  try {
    return parseCartPayload(store.getItem(getCartStorageKey(source)));
  } catch {
    return [];
  }
}

export function writeCart(
  source: CatalogSource,
  items: readonly CartItem[],
  storage?: StorageLike | null,
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.setItem(getCartStorageKey(source), JSON.stringify({ version: STORAGE_VERSION, items }));
    return true;
  } catch {
    return false;
  }
}

export function readFavorites(source: CatalogSource, storage?: StorageLike | null): FavoriteItem[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  try {
    return parseFavoritesPayload(store.getItem(getFavoritesStorageKey(source)));
  } catch {
    return [];
  }
}

export function writeFavorites(
  source: CatalogSource,
  items: readonly FavoriteItem[],
  storage?: StorageLike | null,
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.setItem(
      getFavoritesStorageKey(source),
      JSON.stringify({ version: STORAGE_VERSION, items }),
    );
    return true;
  } catch {
    return false;
  }
}