import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { storeConfig } from "@/config/store";
import { isFavorite, removeFavorite, toggleFavorite, type FavoriteItem } from "@/lib/shop/favorites";
import { getFavoritesStorageKey, parseFavoritesPayload, readFavorites, writeFavorites } from "@/lib/shop/storage";

interface FavoritesContextValue {
  items: readonly FavoriteItem[];
  hydrated: boolean;
  count: number;
  has: (productId: string) => boolean;
  toggle: (productId: string) => boolean;
  remove: (productId: string) => void;
}

const FavoritesContext = createContext<FavoritesContextValue | null>(null);

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const source = storeConfig.catalogSource;
  const [items, setItems] = useState<FavoriteItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const itemsRef = useRef<FavoriteItem[]>([]);
  const loadedRef = useRef(false);

  useEffect(() => {
    const initial = readFavorites(source);
    itemsRef.current = initial;
    loadedRef.current = true;
    setItems(initial);
    setHydrated(true);

    const key = getFavoritesStorageKey(source);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key) return;
      const synced = parseFavoritesPayload(event.newValue);
      itemsRef.current = synced;
      setItems(synced);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [source]);

  const commit = useCallback(
    (next: FavoriteItem[]) => {
      itemsRef.current = next;
      setItems(next);
      if (loadedRef.current) writeFavorites(source, next);
    },
    [source],
  );

  const toggle = useCallback(
    (productId: string) => {
      const result = toggleFavorite(itemsRef.current, productId);
      commit(result.items);
      return result.added;
    },
    [commit],
  );

  const remove = useCallback(
    (productId: string) => {
      commit(removeFavorite(itemsRef.current, productId));
    },
    [commit],
  );

  const has = useCallback((productId: string) => isFavorite(items, productId), [items]);

  const value = useMemo<FavoritesContextValue>(
    () => ({ items, hydrated, count: items.length, has, toggle, remove }),
    [items, hydrated, has, toggle, remove],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error("useFavorites must be used within FavoritesProvider");
  return ctx;
}