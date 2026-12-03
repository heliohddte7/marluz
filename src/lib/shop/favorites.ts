export interface FavoriteItem {
  productId: string;
  addedAt: string;
}

export function isFavorite(items: readonly FavoriteItem[], productId: string): boolean {
  return items.some((i) => i.productId === productId);
}

export function addFavorite(
  items: readonly FavoriteItem[],
  productId: string,
  now?: string,
): FavoriteItem[] {
  if (!productId || isFavorite(items, productId)) return [...items];
  return [...items, { productId, addedAt: now ?? new Date().toISOString() }];
}

export function removeFavorite(items: readonly FavoriteItem[], productId: string): FavoriteItem[] {
  return items.filter((i) => i.productId !== productId);
}

export function toggleFavorite(
  items: readonly FavoriteItem[],
  productId: string,
  now?: string,
): { items: FavoriteItem[]; added: boolean } {
  if (isFavorite(items, productId)) {
    return { items: removeFavorite(items, productId), added: false };
  }
  return { items: addFavorite(items, productId, now), added: true };
}