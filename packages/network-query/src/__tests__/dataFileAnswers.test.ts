import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  createProtocolObjectId,
  dataFileAnswer,
  type Filter,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
  type NcNode,
  VariableValueSchema,
} from '@codaco/shared-consts';

import filter from '../filter.ts';
import { readsOf } from './helpers.ts';

/**
 * Rules about the answers of nodes that a roster added, read from a data file
 * with `dataFileAnswer`, as the interview reads a roster.
 *
 * Architect describes a rule with INCLUDES or EXCLUDES and several options by
 * the shape that an answer of the attribute's type has when it is given
 * during the interview: a categorical answer is a list of options, so
 * "includes Alpha and Bravo" means that the answer contains both, while an
 * ordinal answer is one option, so "includes Low or High" means that the
 * answer is one of them. A rule must read an answer from a data file in the
 * same way, whatever shape the file wrote it in.
 */

type Rule = Filter['rules'][number];
type Operator = Extract<Rule['options'], { attribute: unknown }>['operator'];

const PERSON = 'person';
const CATEGORY = 'category';
const LEVEL = 'level';

const option = (value: string) => ({ label: value, value });
const category = {
  type: 'categorical',
  options: [option('a'), option('b')],
};
const level = { type: 'ordinal', options: [option('low'), option('high')] };

/** A roster with one row for each cell of the two columns. */
const roster = (
  kind: 'csv' | 'json',
  rows: Record<string, { category?: unknown; level?: unknown }>,
): NcNetwork => ({
  nodes: Object.entries(rows).map(([id, cells]): NcNode => ({
    [entityPrimaryKeyProperty]: id,
    type: PERSON,
    [entityAttributesProperty]: Object.fromEntries(
      (
        [
          [CATEGORY, category, cells.category],
          [LEVEL, level, cells.level],
        ] as const
      ).flatMap(([attribute, target, cell]) => {
        const answer = dataFileAnswer(target, cell, kind);
        return answer === undefined
          ? []
          : [[attribute, VariableValueSchema.parse(answer)]];
      }),
    ),
  })),
  edges: [],
  ego: { [entityPrimaryKeyProperty]: 'ego', [entityAttributesProperty]: {} },
});

const rule = (
  attribute: string,
  operator: Operator,
  value: string[] | number,
): Rule => ({
  id: createProtocolObjectId(),
  type: 'node',
  options: {
    type: PERSON,
    attribute: asEntityAttributeReference(attribute),
    operator,
    value,
  },
});

const matching = (network: NcNetwork, ruleToCheck: Rule) =>
  filter(
    { rules: [ruleToCheck] },
    readsOf(network),
  )(network)
    .nodes.map((node) => node[entityPrimaryKeyProperty])
    .toSorted();

describe('rules about answers read from a data file', () => {
  describe.each(['csv', 'json'] as const)('in a %s file', (kind) => {
    const list = (...items: string[]) =>
      kind === 'csv' ? JSON.stringify(items) : items;

    it('read a categorical answer as a list of options, whether the cell names one option or a list', () => {
      const network = roster(kind, {
        onlyA: { category: 'a' },
        listA: { category: list('a') },
        both: { category: list('a', 'b') },
        onlyB: { category: 'b' },
      });

      // "Includes Alpha and Bravo": the answer contains both.
      expect(matching(network, rule(CATEGORY, 'INCLUDES', ['a', 'b']))).toEqual(
        ['both'],
      );
      // "Includes Alpha": the answer contains Alpha.
      expect(matching(network, rule(CATEGORY, 'INCLUDES', ['a']))).toEqual([
        'both',
        'listA',
        'onlyA',
      ]);
      // "Excludes Alpha and Bravo": the answer contains neither.
      expect(matching(network, rule(CATEGORY, 'EXCLUDES', ['a', 'b']))).toEqual(
        [],
      );
      expect(matching(network, rule(CATEGORY, 'EXCLUDES', ['a']))).toEqual([
        'onlyB',
      ]);
      // A single option in a cell is one option chosen.
      expect(matching(network, rule(CATEGORY, 'OPTIONS_EQUALS', 1))).toEqual([
        'listA',
        'onlyA',
        'onlyB',
      ]);
    });

    it('read an ordinal answer as one option, whether the cell names it alone or in a list', () => {
      const network = roster(kind, {
        low: { level: 'low' },
        listLow: { level: list('low') },
        high: { level: list('high') },
        // Names two options, which an ordinal attribute does not store.
        lowAndHigh: { level: list('low', 'high') },
      });

      // "Includes Low or High": the answer is one of them.
      expect(
        matching(network, rule(LEVEL, 'INCLUDES', ['low', 'high'])),
      ).toEqual(['high', 'listLow', 'low']);
      expect(matching(network, rule(LEVEL, 'INCLUDES', ['low']))).toEqual([
        'listLow',
        'low',
      ]);
      // "Excludes Low or High": the answer is neither of them. A node with no
      // answer is one.
      expect(
        matching(network, rule(LEVEL, 'EXCLUDES', ['low', 'high'])),
      ).toEqual(['lowAndHigh']);
      expect(matching(network, rule(LEVEL, 'EXCLUDES', ['low']))).toEqual([
        'high',
        'lowAndHigh',
      ]);
    });
  });
});
