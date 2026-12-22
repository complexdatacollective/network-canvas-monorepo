import { neutralizeCsvFormula } from '@codaco/shared-consts';

const isFormulaAfterApostrophes = (value: string): boolean => {
  const rest = value.replace(/^'+/, '');
  return neutralizeCsvFormula(rest) !== rest;
};

/**
 * `value` with a `'` in front when a spreadsheet would read it as a formula. A
 * value that already has apostrophes before the formula gets one more, so that
 * `removeFormulaGuard` can restore every value exactly.
 */
export const addFormulaGuard = (value: string): string =>
  isFormulaAfterApostrophes(value) ? `'${value}` : value;

export const removeFormulaGuard = (value: string): string =>
  value.startsWith("'") && isFormulaAfterApostrophes(value)
    ? value.slice(1)
    : value;
