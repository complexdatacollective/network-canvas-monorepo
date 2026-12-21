import { describe, expect, it } from 'vitest';

import type { FunctionUse } from '@codaco/protocol-validation';

import { enIntl, esIntl } from '../../../testing/i18n.ts';
import { testId } from '../../../testing/testId.ts';
import {
  firstLettersOf,
  functionMenuLabel,
  functionsOf,
  functionUseText,
  initialsOf,
} from '../functionCatalog.ts';
import { draftOfUse } from '../functionPill.ts';

describe('the examples of First letters and Initials', () => {
  it('keeps the first letters, counting a letter with an accent as one', () => {
    expect(firstLettersOf('Alice', 3, 'en')).toBe('Ali');
    expect(firstLettersOf('Zoé Smith', 3, 'en')).toBe('Zoé');
  });

  it('takes the first letter of each word', () => {
    expect(initialsOf('  Alice   Smith ', 'en')).toBe('AS');
  });
});

describe('a use of a function', () => {
  const NUMBER = testId('function/number');
  const nodeNumber: FunctionUse = { function: 'nodeNumber', about: 'node' };

  it('is read leniently: an invalid one is left out', () => {
    expect(
      functionsOf({
        [NUMBER]: nodeNumber,
        broken: { function: 'firstLetters', count: { number: 0 } },
      }),
    ).toEqual({ [NUMBER]: nodeNumber });
    expect(functionsOf('not a record')).toEqual({});
  });

  it('is named with its parameters in brackets', () => {
    const names = {
      valueName: () => 'Nickname',
      nodeTypeName: () => 'Person',
    };
    expect(
      functionUseText(
        enIntl,
        draftOfUse({
          function: 'findAttribute',
          about: 'node',
          search: { text: 'name' },
        }),
        names,
      ),
    ).toBe('Find attribute (name)');
    expect(
      functionUseText(
        enIntl,
        draftOfUse({
          function: 'findAttribute',
          about: 'node',
          search: { pattern: '^name$' },
        }),
        names,
      ),
    ).toBe('Find attribute (/^name$/)');
    expect(
      functionUseText(
        enIntl,
        { function: 'findAttribute', parameters: {} },
        names,
      ),
    ).toBe('Find attribute (text to look for)');
    expect(
      functionUseText(
        enIntl,
        draftOfUse({
          function: 'firstLetters',
          from: { value: 'node_x' },
          count: { number: 3 },
        }),
        names,
      ),
    ).toBe('First letters (Nickname, 3)');
    expect(
      functionUseText(
        enIntl,
        draftOfUse({ function: 'numberOfNodes', nodeType: 'person' }),
        names,
      ),
    ).toBe('Number of nodes (Person)');
    expect(functionUseText(enIntl, draftOfUse(nodeNumber), names)).toBe(
      'Node number',
    );
  });

  // Spanish writes "e" for "y" before an /i/ sound: the words that join the
  // parameters are chosen by what the parameters show.
  it('joins its parameters by the words that they show', () => {
    const named = (count: string) =>
      functionUseText(
        esIntl,
        draftOfUse({
          function: 'firstLetters',
          from: { value: 'node_name' },
          count: { value: 'node_count' },
        }),
        {
          valueName: (name) => (name === 'node_name' ? 'Nombre' : count),
          nodeTypeName: () => 'Persona',
        },
      );

    expect(named('Hijos')).toContain('(Nombre e Hijos)');
    expect(named('Ingresos')).toContain('(Nombre e Ingresos)');
    expect(named('Edad')).toContain('(Nombre y Edad)');
  });

  it('is listed in the menu with the names of its parameters', () => {
    expect(functionMenuLabel(enIntl, 'firstLetters')).toBe(
      'First letters (attribute, how many)',
    );
    expect(functionMenuLabel(enIntl, 'nodeNumber')).toBe('Node number');
    expect(functionMenuLabel(enIntl, 'today')).toBe('Today’s date');
  });
});
