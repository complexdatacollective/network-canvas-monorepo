import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../__tests__/testIds.ts';
import type { StructuralCodebook } from '../codebook/codebook.ts';
import type { FilterRule } from '../filters/filter.ts';
import {
  namesDynamicAttribute,
  resolveRuleAttribute,
} from '../rule-attributes.ts';

const PERSON = testTypeId('person');
const KNOWS = testTypeId('knows');
const MOOD = testVariableId('mood');
const NOTE = testVariableId('note');
const EGO_AGE = testVariableId('ego-age');
const MAP = testVariableId('map');
const GROUP = testId('group');
const STRONG = testId('strong');
const OLDER = testId('older');
const SIZE = testId('size');

const OPTIONS = [
  { id: testId('good'), value: 'good', label: { en: 'Good' } },
  { id: testId('bad'), value: 'bad', label: { en: 'Bad' } },
];

const codebook: StructuralCodebook = {
  node: {
    [PERSON]: {
      name: 'Person',
      variables: {
        [MOOD]: { name: 'Mood', type: 'ordinal', options: OPTIONS },
      },
      dynamicAttributes: {
        [GROUP]: {
          name: 'Group',
          type: 'categorical',
          options: OPTIONS,
          value: {
            cases: [
              {
                conditionId: testId('c'),
                when: 'met',
                value: { option: testId('good') },
              },
            ],
          },
        },
      },
    },
  },
  edge: {
    [KNOWS]: {
      name: 'Knows',
      variables: { [NOTE]: { name: 'Note', type: 'text' } },
      dynamicAttributes: {
        [STRONG]: { name: 'Strong', type: 'boolean', conditionId: testId('c') },
      },
    },
  },
  ego: {
    variables: { [EGO_AGE]: { name: 'Age', type: 'number' } },
    dynamicAttributes: {
      [OLDER]: { name: 'Older', type: 'number', value: { number: 1 } },
    },
  },
  interview: {
    dynamicAttributes: {
      [SIZE]: { name: 'Size', type: 'number', value: { number: 1 } },
    },
  },
  layouts: { [MAP]: { name: 'Map' } },
};

const resolve = (
  type: 'node' | 'edge',
  entityType: string | undefined,
  attribute?: string,
) =>
  resolveRuleAttribute(codebook, {
    type,
    options: {
      operator: 'EXISTS',
      ...(entityType !== undefined && { type: entityType }),
      ...(attribute !== undefined && { attribute }),
    },
  });
const resolveOf = (type: 'ego' | 'interview', attribute: string) =>
  resolveRuleAttribute(codebook, {
    type,
    options: { operator: 'EXISTS', attribute },
  });

describe('resolveRuleAttribute', () => {
  it('finds an attribute and a dynamic attribute of the rule’s own entity', () => {
    expect(resolve('node', PERSON, MOOD)).toEqual({
      kind: 'attribute',
      id: MOOD,
      name: 'Mood',
      type: 'ordinal',
      options: OPTIONS,
    });
    expect(resolve('node', PERSON, GROUP)).toEqual({
      kind: 'dynamicAttribute',
      id: GROUP,
      name: 'Group',
      type: 'categorical',
      options: OPTIONS,
    });
    expect(resolve('edge', KNOWS, NOTE)).toEqual({
      kind: 'attribute',
      id: NOTE,
      name: 'Note',
      type: 'text',
    });
    expect(resolve('edge', KNOWS, STRONG)).toEqual({
      kind: 'dynamicAttribute',
      id: STRONG,
      name: 'Strong',
      type: 'boolean',
    });
    expect(resolveOf('ego', EGO_AGE)).toMatchObject({
      kind: 'attribute',
      name: 'Age',
    });
    expect(resolveOf('ego', OLDER)).toMatchObject({
      kind: 'dynamicAttribute',
      name: 'Older',
    });
    expect(resolveOf('interview', SIZE)).toEqual({
      kind: 'dynamicAttribute',
      id: SIZE,
      name: 'Size',
      type: 'number',
    });
  });

  it('finds a layout for a node of any type, and only for a node', () => {
    const layout = { kind: 'layout', id: MAP, name: 'Map', type: 'location' };
    expect(resolve('node', PERSON, MAP)).toEqual(layout);
    expect(resolve('node', testTypeId('gone'), MAP)).toEqual(layout);
    expect(resolve('edge', KNOWS, MAP)).toBeUndefined();
    expect(resolveOf('ego', MAP)).toBeUndefined();
  });

  it('finds nothing that belongs to another owner, or that does not exist', () => {
    expect(resolve('node', PERSON, NOTE)).toBeUndefined();
    expect(resolve('node', PERSON, SIZE)).toBeUndefined();
    expect(resolveOf('interview', OLDER)).toBeUndefined();
    expect(resolveOf('ego', SIZE)).toBeUndefined();
    expect(resolve('node', PERSON, 'constructor')).toBeUndefined();
    expect(resolve('node', undefined, MOOD)).toBeUndefined();
  });

  it('finds nothing for a rule that names no attribute', () => {
    const functionRule: Pick<FilterRule, 'type' | 'options'> = {
      type: 'function',
      options: { function: testId('f'), operator: 'EXISTS' },
    };
    expect(resolveRuleAttribute(codebook, functionRule)).toBeUndefined();
    expect(resolve('node', PERSON)).toBeUndefined();
  });
});

describe('namesDynamicAttribute', () => {
  const about = (attribute: string): Pick<FilterRule, 'type' | 'options'> => ({
    type: 'node',
    options: { type: PERSON, attribute, operator: 'EXISTS' },
  });

  it('tells a dynamic attribute from an attribute and a layout', () => {
    expect(namesDynamicAttribute(codebook, about(GROUP))).toBe(true);
    expect(namesDynamicAttribute(codebook, about(MOOD))).toBe(false);
    expect(namesDynamicAttribute(codebook, about(MAP))).toBe(false);
  });

  it('knows of none without a codebook', () => {
    expect(namesDynamicAttribute(undefined, about(GROUP))).toBe(false);
  });
});
