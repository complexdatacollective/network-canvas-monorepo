import { describe, expect, it } from 'vitest';

import type { FunctionUse } from '@codaco/protocol-validation';

import { enIntl } from '../../../testing/i18n.ts';
import { testId } from '../../../testing/testId.ts';
import {
  firstLettersOf,
  functionMenuLabel,
  functionsOf,
  functionUseAddition,
  functionUseLabel,
  initialsOf,
} from '../functionCatalog.ts';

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

  it('is a new use each time it is put in, even with the same settings', () => {
    const first = functionUseAddition(nodeNumber);
    const again = functionUseAddition({ ...nodeNumber });
    expect(again.id).not.toBe(first.id);
    const existing = { conditions: {}, functions: { [NUMBER]: nodeNumber } };
    expect(again.add(first.add(existing))).toEqual({
      conditions: {},
      functions: {
        [NUMBER]: nodeNumber,
        [first.id]: nodeNumber,
        [again.id]: nodeNumber,
      },
    });
  });

  it('is read leniently: an invalid one is left out', () => {
    expect(
      functionsOf({
        [NUMBER]: nodeNumber,
        broken: { function: 'firstLetters', count: 0 },
      }),
    ).toEqual({ [NUMBER]: nodeNumber });
    expect(functionsOf('not a record')).toEqual({});
  });

  it('is named with its settings in brackets', () => {
    const names = {
      valueName: () => 'Nickname',
      nodeTypeName: () => 'Person',
    };
    expect(
      functionUseLabel(
        enIntl,
        { function: 'findAttribute', about: 'node', search: 'name' },
        names,
      ),
    ).toBe('Find attribute (name)');
    expect(
      functionUseLabel(
        enIntl,
        { function: 'firstLetters', value: 'node_x', count: 3 },
        names,
      ),
    ).toBe('First letters (Nickname, 3)');
    expect(
      functionUseLabel(
        enIntl,
        { function: 'numberOfNodes', nodeType: 'person' },
        names,
      ),
    ).toBe('Number of nodes (Person)');
    expect(functionUseLabel(enIntl, nodeNumber, names)).toBe('Node number');
  });

  it('is listed in the menu with the names of its settings', () => {
    expect(functionMenuLabel(enIntl, 'firstLetters')).toBe(
      'First letters (attribute, how many)',
    );
    expect(functionMenuLabel(enIntl, 'nodeNumber')).toBe('Node number');
    expect(functionMenuLabel(enIntl, 'today')).toBe('Today’s date');
  });
});
