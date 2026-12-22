import Papa from 'papaparse';

import { removeFormulaGuard } from './csvFormulaGuard';

export default async function parseCSV<T>(csvFile: File): Promise<T[]> {
  return new Promise((resolve, reject) => {
    Papa.parse<T>(csvFile, {
      skipEmptyLines: true,
      header: true,
      transform: removeFormulaGuard,
      error: (error) => {
        reject(error);
      },
      complete: (results) => {
        resolve(results.data);
      },
    });
  });
}
