import { act, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CartProvider, useCart } from "@/hooks/useCart";
import { FavoritesProvider, useFavorites } from "@/hooks/useFavorites";
import {
  getCartStorageKey,
  getFavoritesStorageKey,
  parseCartPayload,
  parseFavoritesPayload,
  readCart,
  readFavorites,
  writeCart,
  writeFavorites,
  type StorageLike,
} from "./storage";

function makeMemoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
  };
}

describe("storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("persists and restores cart and favorites scoped by catalog source", () => {
    const store = makeMemoryStorage();
    writeCart("demo", [{ productId: "p1", variantId: "v1", quantity: 2, addedAt: "t1" }], store);
    writeFavorites("demo", [{ productId: "p1", addedAt: "t1" }], store);

    expect(readCart("demo", store)).toHaveLength(1);
    expect(readCart("database", store)).toEqual([]);
    expect(readFavorites("demo", store)).toHaveLength(1);
    expect(readFavorites("database", store)).toEqual([]);
  });

  it("handles corrupted JSON, wrong version, invalid entries, and unavailable storage", () => {
    expect(parseCartPayload("{broken")).toEqual([]);
    expect(parseCartPayload(JSON.stringify({ version: 99, items: [] }))).toEqual([]);
    expect(
      parseCartPayload(
        JSON.stringify({
          version: 1,
          items: [
            { productId: "p1", variantId: "v1", quantity: 2, addedAt: "t1" },
            { productId: "p1", variantId: "v1", quantity: 9, addedAt: "t2" },
            { productId: "p2", variantId: "v2", quantity: 0, addedAt: "t1" },
            { productId: "", variantId: "v3", quantity: 1, addedAt: "t1" },
          ],
        }),
      ),
    ).toEqual([{ productId: "p1", variantId: "v1", quantity: 2, addedAt: "t1" }]);

    expect(parseFavoritesPayload("{broken")).toEqual([]);
    expect(readCart("demo", null)).toEqual([]);
    expect(writeCart("demo", [], null)).toBe(false);

    const throwing: StorageLike = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("quota"); },
    };
    expect(readCart("demo", throwing)).toEqual([]);
    expect(writeCart("demo", [], throwing)).toBe(false);
  });

  it("does not overwrite stored data during initial hydration and syncs across tabs", () => {
    const cartKey = getCartStorageKey("demo");
    const favKey = getFavoritesStorageKey("demo");
    window.localStorage.setItem(
      cartKey,
      JSON.stringify({ version: 1, items: [{ productId: "p1", variantId: "v1", quantity: 3, addedAt: "t1" }] }),
    );
    window.localStorage.setItem(
      favKey,
      JSON.stringify({ version: 1, items: [{ productId: "p1", addedAt: "t1" }] }),
    );

    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");

    function Probe() {
      const cart = useCart();
      const fav = useFavorites();
      return <div data-testid="probe">{`${cart.itemCount}:${fav.count}`}</div>;
    }

    render(
      <FavoritesProvider>
        <CartProvider>
          <Probe />
        </CartProvider>
      </FavoritesProvider>,
    );

    expect(screen.getByTestId("probe").textContent).toBe("3:1");
    expect(setItemSpy).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: cartKey,
          newValue: JSON.stringify({
            version: 1,
            items: [{ productId: "p1", variantId: "v1", quantity: 5, addedAt: "t1" }],
          }),
        }),
      );
    });

    expect(screen.getByTestId("probe").textContent).toBe("5:1");
    expect(setItemSpy).not.toHaveBeenCalled();
    setItemSpy.mockRestore();
  });
});