export function resolveSetPosition({ units, avgCost, totalCost }) {
  let u = Number(units || 0);
  let c = Number(avgCost || 0);
  const tc = Number(totalCost || 0);
  if (u <= 0 && tc > 0 && c > 0) {
    u = tc / c;
  } else if (u > 0 && c <= 0 && tc > 0) {
    c = tc / u;
  }
  return {
    units: u,
    avgCost: c,
    totalCost: u > 0 && c > 0 ? u * c : tc,
  };
}

export function applyDcaBuy({
  oldUnits,
  oldAvgCost,
  amountThb,
  navPrice,
  existingFirstBuyDate,
  txDate,
}) {
  const unitsAdded = amountThb / navPrice;
  const newUnits = oldUnits + unitsAdded;
  const newAvgCost =
    newUnits > 0 ? (oldUnits * oldAvgCost + amountThb) / newUnits : 0;
  const nextFirstBuyDate =
    !existingFirstBuyDate || txDate < existingFirstBuyDate
      ? txDate
      : existingFirstBuyDate;
  return { unitsAdded, newUnits, newAvgCost, nextFirstBuyDate };
}

export function applyDcaDelete({
  oldUnits,
  oldAvgCost,
  txUnitsAdded,
  txAmountThb,
}) {
  const newUnits = Math.max(0, oldUnits - txUnitsAdded);
  const remCost = Math.max(0, oldUnits * oldAvgCost - txAmountThb);
  const newAvgCost = newUnits > 1e-9 ? remCost / newUnits : 0;
  return {
    newUnits: newUnits <= 1e-9 ? 0 : newUnits,
    newAvgCost,
  };
}

export function validateUpdateResult(rows, error) {
  if (error) {
    return { ok: false, error: error.message || "Update failed" };
  }
  const row = rows?.[0];
  if (!row) {
    return {
      ok: false,
      error: "Could not save changes — no matching row updated.",
    };
  }
  return { ok: true, row };
}
