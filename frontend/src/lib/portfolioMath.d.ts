export function resolveSetPosition(input: {
  units: number | string;
  avgCost: number | string;
  totalCost: number | string;
}): {
  units: number;
  avgCost: number;
  totalCost: number;
};

export function applyDcaBuy(input: {
  oldUnits: number;
  oldAvgCost: number;
  amountThb: number;
  navPrice: number;
  existingFirstBuyDate: string | null;
  txDate: string;
}): {
  unitsAdded: number;
  newUnits: number;
  newAvgCost: number;
  nextFirstBuyDate: string;
};

export function applyDcaDelete(input: {
  oldUnits: number;
  oldAvgCost: number;
  txUnitsAdded: number;
  txAmountThb: number;
}): {
  newUnits: number;
  newAvgCost: number;
};

export function validateUpdateResult<T>(
  rows: T[] | null | undefined,
  error: { message?: string } | null | undefined
): { ok: true; row: T } | { ok: false; error: string };
