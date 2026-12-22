import Papa from 'papaparse';

import { neutralizeCsvFormula } from '@codaco/shared-consts';

// Undoes the apostrophe that `stringifyCSV` adds, so that a participant list
// exported from Fresco is imported with its original identifiers and labels.
const restoreGuardedCell = (value: string): string => {
  const original = value.slice(1);
  return neutralizeCsvFormula(original) === value ? original : value;
};

export default async function parseCSV<T>(csvFile: File): Promise<T[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<T>(csvFile, {
      skipEmptyLines: true,
      header: true,
      transform: restoreGuardedCell,
      error: (error) => {
        reject(error);
      },
      complete: (results) => {
        resolve(results.data);
      },
    });
  });
}
