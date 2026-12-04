import { describe, expect, it } from "vitest";
import { addFavorite, isFavorite, removeFavorite, toggleFavorite } from "./favorites";

describe("favorites", () => {
  it("toggles favorites without duplicates", () => {
    const t1 = toggleFavorite([], "p1", "t1");
    expect(t1.added).toBe(true);
    expect(isFavorite(t1.items, "p1")).toBe(true);

    const dup = addFavorite(t1.items, "p1", "t2");
    expect(dup).toHaveLength(1);

    const t2 = toggleFavorite(dup, "p1");
    expect(t2.added).toBe(false);
    expect(isFavorite(t2.items, "p1")).toBe(false);
    expect(removeFavorite(t1.items, "p1")).toEqual([]);
  });
});