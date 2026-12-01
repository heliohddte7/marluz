import { describe, expect, it } from "vitest";
import { calcAdjustmentDelta, calcShortageToMin, friendlyStockError, requiresNotes, validateStockMove } from "./stock-movements";

describe("stock-movements rules", () => {
  it("calculates positive, negative and zero adjustment deltas", () => {
    expect(calcAdjustmentDelta(5, 8)).toBe(3);
    expect(calcAdjustmentDelta(5, 2)).toBe(-3);
    expect(calcAdjustmentDelta(5, 5)).toBe(0);
  });

  it("calculates shortage to minimum including zero minimum", () => {
    expect(calcShortageToMin(2, 6)).toBe(4);
    expect(calcShortageToMin(6, 6)).toBe(0);
    expect(calcShortageToMin(8, 6)).toBe(0);
    expect(calcShortageToMin(0, 0)).toBe(0);
    expect(calcShortageToMin(0, 3)).toBe(3);
  });

  it("validates entry and exit bounds including reserved stock", () => {
    expect(validateStockMove({ variantId: "v1", type: "entry", quantity: 4, reason: "receipt", notes: "", currentPhysical: 5, reserved: 0 })).toBeNull();
    expect(validateStockMove({ variantId: "v1", type: "entry", quantity: 0, reason: "receipt", notes: "", currentPhysical: 5, reserved: 0 })).toMatch(/maior que zero/);
    expect(validateStockMove({ variantId: "v1", type: "exit", quantity: 3, reason: "loss", notes: "", currentPhysical: 5, reserved: 2 })).toBeNull();
    expect(validateStockMove({ variantId: "v1", type: "exit", quantity: 6, reason: "loss", notes: "", currentPhysical: 5, reserved: 0 })).toMatch(/superior ao estoque/);
    expect(validateStockMove({ variantId: "v1", type: "exit", quantity: 4, reason: "loss", notes: "", currentPhysical: 5, reserved: 2 })).toMatch(/abaixo do reservado/);
  });

  it("validates adjustment bounds and no-op rejection", () => {
    expect(validateStockMove({ variantId: "v1", type: "adjustment", quantity: 8, reason: "physical_count", notes: "", currentPhysical: 5, reserved: 2 })).toBeNull();
    expect(validateStockMove({ variantId: "v1", type: "adjustment", quantity: 5, reason: "physical_count", notes: "", currentPhysical: 5, reserved: 2 })).toMatch(/igual ao estoque/);
    expect(validateStockMove({ variantId: "v1", type: "adjustment", quantity: 1, reason: "discrepancy_fix", notes: "", currentPhysical: 5, reserved: 2 })).toMatch(/abaixo do reservado/);
  });

  it("requires notes for justified 'other' reasons", () => {
    expect(requiresNotes("entry", "other_entry")).toBe(true);
    expect(requiresNotes("exit", "other_exit")).toBe(true);
    expect(requiresNotes("entry", "receipt")).toBe(false);
    expect(validateStockMove({ variantId: "v1", type: "entry", quantity: 2, reason: "other_entry", notes: "   ", currentPhysical: 5, reserved: 0 })).toMatch(/observação/);
  });

  it("maps database stock error codes to Portuguese messages", () => {
    expect(friendlyStockError("STOCK_OP_CONFLICT: ...")).toMatch(/outros dados/);
    expect(friendlyStockError("STOCK_NEGATIVE: ...")).toMatch(/negativo/);
    expect(friendlyStockError("STOCK_BELOW_RESERVED: ...")).toMatch(/reservada/);
    expect(friendlyStockError("STOCK_IMMUTABLE: ...")).toMatch(/imutável/);
    expect(friendlyStockError("STOCK_DIRECT_WRITE: ...")).toMatch(/Alteração direta/);
    expect(friendlyStockError("STOCK_OPENING_DUPLICATE: ...")).toMatch(/saldo inicial/);
  });
});