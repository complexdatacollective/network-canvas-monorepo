import { describe, expect, it } from 'vitest';

import { readMessage } from '../../testing/i18n.ts';
import { readRosterFacts } from '../rosterFacts.ts';

const COMBINING_ACUTE = String.fromCharCode(0x301);

const read = (text: string, source: string) =>
  readRosterFacts({
    bytes: new TextEncoder().encode(text),
    contentType: source.endsWith('.csv') ? 'text/csv' : 'application/json',
    source,
  });

const readCsv = (text: string) => read(text, 'roster.csv');

const refusal = async (facts: ReturnType<typeof read>) => {
  const result = await facts;
  if (!('unreadable' in result)) throw new Error('The roster was accepted.');
  return readMessage(result.unreadable);
};

describe('readRosterFacts', () => {
  describe('columns', () => {
    it('lists the columns of a CSV file in the order of the file, each with the type inferred from its values', async () => {
      expect(
        await readCsv(
          'surname,age,joined\nLovelace,36,1833-06\nHopper,,1934-12\n',
        ),
      ).toMatchObject({
        // Sorted for the summary; in the order of the file for a mapping.
        variableNames: ['age', 'joined', 'surname'],
        columns: [
          { heading: 'surname', inferredType: { type: 'text' } },
          { heading: 'age', inferredType: { type: 'number' } },
          {
            heading: 'joined',
            inferredType: { type: 'datetime', resolution: 'month' },
          },
        ],
      });
    });

    it('lists the attribute names of a JSON network’s nodes in the order in which they first appear', async () => {
      expect(
        await read(
          JSON.stringify({
            nodes: [
              { attributes: { name: 'Ada' } },
              { attributes: { born: '1815-12-10', name: 'Grace' } },
            ],
            edges: [{ attributes: { weight: 1 } }],
          }),
          'roster.json',
        ),
      ).toMatchObject({
        columns: [
          { heading: 'name', inferredType: { type: 'text' } },
          {
            heading: 'born',
            inferredType: { type: 'datetime', resolution: 'full' },
          },
        ],
      });
    });
  });

  describe('headings', () => {
    it('refuses a heading with a space at the end, naming it', async () => {
      expect(await refusal(readCsv('name,"notes "\nAda,x\n'))).toBe(
        'the "notes " attribute cannot be used as a variable name: a name cannot be empty, start or end with a space, or contain line breaks, tabs or other control characters',
      );
    });

    it('refuses a JSON attribute name with a space at the start', async () => {
      expect(
        await refusal(
          read(
            JSON.stringify({ nodes: [{ attributes: { ' notes': 'x' } }] }),
            'roster.json',
          ),
        ),
      ).toContain('the " notes" attribute cannot be used as a variable name');
    });

    it('accepts a heading spelled with a decomposed accent, as written', async () => {
      const decomposed = `Cafe${COMBINING_ACUTE}`;

      expect(await readCsv(`${decomposed}\nespresso\n`)).toMatchObject({
        variableNames: [decomposed],
      });
    });

    it('refuses headings that are one name written composed and decomposed, naming both', async () => {
      const composed = `Caf${String.fromCharCode(0xe9)}`;
      const decomposed = `Cafe${COMBINING_ACUTE}`;

      expect(
        await refusal(readCsv(`${composed},${decomposed}\nespresso,latte\n`)),
      ).toBe(
        `the "${decomposed}" and "${composed}" attributes are the same name written in two different ways, such as an accented letter typed as one character in one and as two in the other`,
      );
    });

    it('accepts headings that differ only in case', async () => {
      expect(await readCsv('Name,name\nAda,Lovelace\n')).toMatchObject({
        variableNames: ['Name', 'name'],
      });
    });

    it('reads an unquoted heading without the spaces round it, as the interview does', async () => {
      expect(await readCsv(' name ,age\nAda,36\n')).toMatchObject({
        variableNames: ['age', 'name'],
      });
    });

    it('lists headings named after Object.prototype members', async () => {
      expect(
        await readCsv('name,__proto__,constructor,toString\nAda,a,b,c\n'),
      ).toEqual({
        counts: { nodes: 1, edges: 0 },
        variableNames: ['__proto__', 'constructor', 'name', 'toString'],
        columns: [
          ['name', 'Ada'],
          ['__proto__', 'a'],
          ['constructor', 'b'],
          ['toString', 'c'],
        ].map(([heading, value]) => ({
          heading,
          inferredType: { type: 'text' },
          sampleValues: [value],
          storableTypes: [],
          optionValues: [value],
        })),
      });
    });
  });

  describe('rows', () => {
    it('accepts blank lines between rows, which the interview skips', async () => {
      expect(await readCsv('name\nAda\n\nGrace\n\n')).toEqual({
        counts: { nodes: 2, edges: 0 },
        variableNames: ['name'],
        columns: [
          {
            heading: 'name',
            inferredType: { type: 'text' },
            sampleValues: ['Ada', 'Grace'],
            storableTypes: [],
            optionValues: ['Ada', 'Grace'],
          },
        ],
      });
    });

    it.each([
      ['a cell too many', 'name,age\nAda,36,unexpected\n'],
      ['a cell too few', 'name,age\nAda,36\nGrace\n'],
    ])('refuses a row with %s', async (_label, text) => {
      expect(await refusal(readCsv(text))).toBe(
        'the selected file is not a readable network',
      );
    });

    it('names a JSON node by its place in the list of nodes', async () => {
      expect(
        await refusal(
          read(
            JSON.stringify({
              nodes: [
                { attributes: { name: 'Ada' } },
                { attributes: { name: 'Grace', home: { city: 'Arlington' } } },
              ],
            }),
            'roster.json',
          ),
        ),
      ).toBe(
        'the selected file is not a readable network: the "home" attribute of node 2 is not a value a variable can hold',
      );
    });
  });
});
