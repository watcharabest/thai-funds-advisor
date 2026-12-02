import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyDcaBuy,
  applyDcaDelete,
  resolveSetPosition,
  validateUpdateResult,
} from "../src/lib/portfolioMath.mjs";

describe("portfolioMath", () => {
  it("computes avgCost from units and totalCost in Set Position", () => {
    const res = resolveSetPosition({ units: 1000, avgCost: 0, totalCost: 12500 });
    assert.equal(res.units, 1000);
    assert.equal(res.avgCost, 12.5);
    assert.equal(res.totalCost, 12500);
  });

  it("computes units from totalCost and avgCost in Set Position", () => {
    const res = resolveSetPosition({ units: 0, avgCost: 10, totalCost: 5000 });
    assert.equal(res.units, 500);
    assert.equal(res.avgCost, 10);
  });

  it("computes weighted average cost across multiple + DCA buys", () => {
    const buy1 = applyDcaBuy({
      oldUnits: 0,
      oldAvgCost: 0,
      amountThb: 5000,
      navPrice: 10,
      existingFirstBuyDate: null,
      txDate: "2026-10-01",
    });
    assert.equal(buy1.unitsAdded, 500);
    assert.equal(buy1.newUnits, 500);
    assert.equal(buy1.newAvgCost, 10);
    assert.equal(buy1.nextFirstBuyDate, "2026-10-01");

    const buy2 = applyDcaBuy({
      oldUnits: buy1.newUnits,
      oldAvgCost: buy1.newAvgCost,
      amountThb: 6000,
      navPrice: 12,
      existingFirstBuyDate: buy1.nextFirstBuyDate,
      txDate: "2026-11-01",
    });
    assert.equal(buy2.unitsAdded, 500);
    assert.equal(buy2.newUnits, 1000);
    assert.equal(buy2.newAvgCost, 11);
    assert.equal(buy2.nextFirstBuyDate, "2026-10-01");
  });

  it("recalculates units and avgCost on DCA delete, including down to 0", () => {
    const afterDel1 = applyDcaDelete({
      oldUnits: 1000,
      oldAvgCost: 11,
      txUnitsAdded: 500,
      txAmountThb: 6000,
    });
    assert.equal(afterDel1.newUnits, 500);
    assert.equal(afterDel1.newAvgCost, 10);

    const afterDel2 = applyDcaDelete({
      oldUnits: 500,
      oldAvgCost: 10,
      txUnitsAdded: 500,
      txAmountThb: 5000,
    });
    assert.equal(afterDel2.newUnits, 0);
    assert.equal(afterDel2.newAvgCost, 0);
  });

  it("rejects 0-row Supabase updates instead of returning false success", () => {
    const res = validateUpdateResult([], null);
    assert.equal(res.ok, false);
    assert.match(res.error, /no matching row updated/i);
  });
});
