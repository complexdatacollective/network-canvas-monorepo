import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';

import parseCSV from '../parseCSV';
import stringifyCSV from '../stringifyCSV';

const FORMULAS = ['=1+1', '+15550100', '-5', '@SUM(A1)', '\t=1', '\r=1'];

describe('stringifyCSV', () => {
  it.each([...FORMULAS, '=1+1\nsecond line'])(
    'puts an apostrophe before %j',
    (label) => {
      const { data } = Papa.parse<string[]>(stringifyCSV([{ label }]));
      expect(data).toEqual([['label'], [`'${label}`]]);
    },
  );

  it('guards a column name that begins like a formula', () => {
    expect(stringifyCSV([{ '=total': 'one' }])).toBe("'=total\r\none");
  });

  it('leaves other values unchanged', () => {
    expect(stringifyCSV([{ identifier: 'a=b', label: "O'Brien" }])).toBe(
      "identifier,label\r\na=b,O'Brien",
    );
  });
});

describe('parseCSV', () => {
  it('restores the values in a file written by stringifyCSV', async () => {
    const rows = [
      ...FORMULAS,
      ...FORMULAS.map((formula) => `'${formula}`),
      ...FORMULAS.map((formula) => `''${formula}`),
      'plain',
      "'quoted'",
      "O'Brien",
      "'",
      "''",
      '',
    ].map((label, index) => ({ identifier: `p${index}`, label }));
    const file = new File([stringifyCSV(rows)], 'participants.csv');

    await expect(parseCSV(file)).resolves.toEqual(rows);
  });

  // A researcher may keep only these columns of an export before importing it,
  // so nothing in the file says that Fresco wrote it.
  it('removes the apostrophe from a list that contains only the import columns', async () => {
    const file = new File(["identifier,label\n'+15550100,'=1+1"], 'edited.csv');

    await expect(parseCSV(file)).resolves.toEqual([
      { identifier: '+15550100', label: '=1+1' },
    ]);
  });
});
