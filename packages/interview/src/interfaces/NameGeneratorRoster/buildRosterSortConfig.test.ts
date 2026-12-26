import { describe, expect, it } from 'vitest';

import type { Variable } from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { testId, testVariableId } from '../../__tests__/testIds';
import { buildRosterSortConfig } from './buildRosterSortConfig';

const nameVariableId = testVariableId('var-name');
const ageVariableId = testVariableId('var-age');
const lastNameVariableId = testVariableId('var-last');
const firstNameVariableId = testVariableId('var-first');
const levelVariableId = testVariableId('var-level');

const nodeVariables: Record<string, Variable> = {
  [nameVariableId]: { name: 'name', type: 'text' },
  [ageVariableId]: { name: 'age', type: 'number' },
  [lastNameVariableId]: {
    name: 'lastName',
    type: 'text',
  },
  [firstNameVariableId]: {
    name: 'firstName',
    type: 'text',
  },
  [levelVariableId]: {
    name: 'level',
    type: 'ordinal',
    options: [
      {
        id: testId('buildRosterSortConfig option 1'),
        label: { en: 'Low' },
        value: 'low',
      },
      {
        id: testId('buildRosterSortConfig option 2'),
        label: { en: 'Medium' },
        value: 'medium',
      },
      {
        id: testId('buildRosterSortConfig option 3'),
        label: { en: 'High' },
        value: 'high',
      },
    ],
  },
};

const path = (uuid: string) => ['data', entityAttributesProperty, uuid];

describe('buildRosterSortConfig', () => {
  it('returns undefined config when sortOptions is undefined', () => {
    const result = buildRosterSortConfig(undefined, nodeVariables);
    expect(result.initialSortRules).toBeUndefined();
    expect(result.sortableProperties).toBeUndefined();
  });

  it('returns initialSortRules undefined (data-file order) when sortOrder is absent', () => {
    const result = buildRosterSortConfig(
      { sortableProperties: [{ label: 'Age', variable: ageVariableId }] },
      nodeVariables,
    );
    // No initial sort => data-file order preserved (NOT defaulted to name).
    expect(result.initialSortRules).toBeUndefined();
    // sortableProperties computed independently of sortOrder.
    expect(result.sortableProperties).toEqual([
      { property: path(ageVariableId), label: 'Age', type: 'number' },
    ]);
  });

  it('returns initialSortRules undefined when sortOrder is empty', () => {
    const result = buildRosterSortConfig({ sortOrder: [] }, nodeVariables);
    expect(result.initialSortRules).toBeUndefined();
  });

  it("sorts by the order of the data file's rows where a rule names Existing order", () => {
    const existingOrder = testId('existing order');
    const result = buildRosterSortConfig(
      {
        sortOrder: [
          { property: lastNameVariableId, direction: 'asc' },
          { function: existingOrder, direction: 'desc' },
          { contextual: 'existingOrder', direction: 'asc' },
        ],
      },
      nodeVariables,
    );
    expect(result.initialSortRules).toEqual([
      { property: path(lastNameVariableId), direction: 'asc', type: 'string' },
      { property: '*', direction: 'desc', type: 'number' },
      { property: '*', direction: 'asc', type: 'number' },
    ]);
  });

  it('maps the full multi-key sortOrder array, not just the first rule', () => {
    const result = buildRosterSortConfig(
      {
        sortOrder: [
          { property: lastNameVariableId, direction: 'asc' },
          { property: firstNameVariableId, direction: 'asc' },
        ],
      },
      nodeVariables,
    );
    expect(result.initialSortRules).toEqual([
      { property: path(lastNameVariableId), direction: 'asc', type: 'string' },
      { property: path(firstNameVariableId), direction: 'asc', type: 'string' },
    ]);
  });

  it('preserves ranked ordinal sorting with hierarchy instead of degrading to string', () => {
    const result = buildRosterSortConfig(
      { sortOrder: [{ property: levelVariableId, direction: 'asc' }] },
      nodeVariables,
    );
    expect(result.initialSortRules).toEqual([
      {
        property: path(levelVariableId),
        direction: 'asc',
        type: 'hierarchy',
        hierarchy: ['low', 'medium', 'high'],
      },
    ]);
  });

  it('carries hierarchy through ordinal sortableProperties', () => {
    const result = buildRosterSortConfig(
      { sortableProperties: [{ label: 'Level', variable: levelVariableId }] },
      nodeVariables,
    );
    expect(result.sortableProperties).toEqual([
      {
        property: path(levelVariableId),
        label: 'Level',
        type: 'hierarchy',
        hierarchy: ['low', 'medium', 'high'],
      },
    ]);
  });

  it('reads an attribute by its id only, never by its name', () => {
    const result = buildRosterSortConfig(
      { sortOrder: [{ property: 'age', direction: 'asc' }] },
      nodeVariables,
    );
    // `age` is the attribute's name, not its id: it names no attribute, so
    // it is sorted as text at the path of that id.
    expect(result.initialSortRules).toEqual([
      { property: path('age'), direction: 'asc', type: 'string' },
    ]);
  });

  it('never reads a sort property from the prototype', () => {
    const result = buildRosterSortConfig(
      { sortOrder: [{ property: 'constructor', direction: 'asc' }] },
      nodeVariables,
    );
    expect(result.initialSortRules).toEqual([
      { property: path('constructor'), direction: 'asc', type: 'string' },
    ]);
  });
});
