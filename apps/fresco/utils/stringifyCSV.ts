import { unparse } from 'papaparse';

import { neutralizeCsvFormula } from '@codaco/shared-consts';

// PapaParse's own `escapeFormulae: true` misses a formula in a cell that
// contains a line break, so the cells are guarded before they reach it.
export default function stringifyCSV(rows: Record<string, string>[]): string {
  return unparse(
    rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([column, value]) => [
          neutralizeCsvFormula(column),
          neutralizeCsvFormula(value),
        ]),
      ),
    ),
    { header: true },
  );
}
