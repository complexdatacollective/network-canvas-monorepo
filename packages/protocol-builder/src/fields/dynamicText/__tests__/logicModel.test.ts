import { describe, expect, it } from 'vitest';

import { attributeName } from '@codaco/protocol-validation/testing';

import type { DynamicValueChoice } from '../../../localization/dynamicValueCatalog.ts';
import { conditionVersionKey } from '../../../localization/messageDocument.ts';
import { conditionalTextOf } from '../conditionalTextModel.ts';
import {
  carriedCases,
  contentAfterChange,
  type LogicState,
  logicStateOf,
  logicWithValue,
} from '../logicModel.ts';

const RULES_A = conditionVersionKey('11111111-1111-4111-8111-111111111111');
const RULES_B = conditionVersionKey('22222222-2222-4222-8222-222222222222');

const GENDER = attributeName('node', '33333333-3333-4333-8333-333333333333');
const AGE = attributeName('node', '44444444-4444-4444-8444-444444444444');

/** Cases with content, except those written with a `-` before the key. */
const cases = (...keys: string[]) =>
  keys.map((key) =>
    key.startsWith('-')
      ? { key: key.slice(1), filled: false }
      : { key, filled: true },
  );

const carried = (before: ReturnType<typeof cases>, after: string[]) => {
  const { from, dropped } = carriedCases(before, after);
  return { from: Object.fromEntries(from), dropped };
};

describe('carriedCases', () => {
  it('leaves the content of a case that is still there in it', () => {
    expect(
      carried(cases('yes', 'no', 'missing'), ['yes', 'no', 'missing']),
    ).toEqual({ from: {}, dropped: 0 });
  });

  it('puts the content of the last case in the last case, and the others in order', () => {
    expect(
      carried(cases(RULES_A, RULES_B, 'otherwise'), [
        'one',
        'few',
        'other',
        'missing',
      ]),
    ).toEqual({
      from: { one: RULES_A, few: RULES_B, other: 'otherwise' },
      dropped: 0,
    });
  });

  it('gives the case for the first rules to the first answer', () => {
    expect(
      carried(cases(RULES_A, 'otherwise'), [
        'woman',
        'man',
        'otherwise',
        'missing',
      ]),
    ).toEqual({ from: { woman: RULES_A }, dropped: 0 });
  });

  it('keeps the content of “Not known” for “Not known”', () => {
    expect(
      carried(cases('one', 'other', 'missing'), [
        'yes',
        'no',
        'otherwise',
        'missing',
      ]),
    ).toEqual({ from: { yes: 'one', otherwise: 'other' }, dropped: 0 });
  });

  it('puts content without a place in the last case, if that has none', () => {
    expect(
      carried(cases(RULES_A, RULES_B, '-otherwise'), ['one', 'other']),
    ).toEqual({ from: { one: RULES_A, other: RULES_B }, dropped: 0 });
  });

  it('never puts content in “Not known”, but drops it', () => {
    expect(
      carried(cases('woman', 'man', 'otherwise', '-missing'), [
        'one',
        'other',
        'missing',
      ]),
    ).toEqual({ from: { one: 'woman', other: 'otherwise' }, dropped: 1 });
  });

  it('puts the content of “Not known” in the last case only if that has none, and drops it otherwise', () => {
    expect(
      carried(cases('-one', '-other', 'missing'), [RULES_A, 'otherwise']),
    ).toEqual({ from: { otherwise: 'missing' }, dropped: 0 });
    expect(
      carried(cases('one', 'other', 'missing'), [RULES_A, 'otherwise']),
    ).toEqual({ from: { [RULES_A]: 'one', otherwise: 'other' }, dropped: 1 });
  });

  it('carries nothing out of a case without content', () => {
    expect(
      carried(cases('-woman', 'man', '-otherwise'), ['one', 'other']),
    ).toEqual({ from: { one: 'man' }, dropped: 0 });
  });
});

describe('contentAfterChange', () => {
  const answers: LogicState = {
    kind: 'answers',
    conditionVersions: [],
    value: GENDER,
    answerKeys: ['woman', 'man'],
  };

  it('deletes the content of a case that is removed, and moves no other', () => {
    const { from, dropped } = contentAfterChange(
      answers,
      { ...answers, answerKeys: ['man'] },
      cases('woman', 'man', '-otherwise', '-missing'),
      ['man', 'otherwise', 'missing'],
    );
    expect(Object.fromEntries(from)).toEqual({});
    expect(dropped).toBe(1);
  });

  it('carries the content over when what the cases depend on changes', () => {
    const before = cases('woman', 'man', '-otherwise', '-missing');
    const byNumber = contentAfterChange(
      answers,
      { ...answers, kind: 'number', value: AGE, answerKeys: [] },
      before,
      ['one', 'other', 'missing'],
    );
    expect(Object.fromEntries(byNumber.from)).toEqual({
      one: 'woman',
      other: 'man',
    });
    expect(byNumber.dropped).toBe(0);
    const otherAttribute = contentAfterChange(
      answers,
      { ...answers, value: AGE, answerKeys: ['a', 'b'] },
      before,
      ['a', 'b', 'otherwise', 'missing'],
    );
    expect(Object.fromEntries(otherAttribute.from)).toEqual({
      a: 'woman',
      b: 'man',
    });
  });
});

describe('logic on the node type of a node', () => {
  const PERSON = 'type_person';
  const PLACE = 'type_place';
  const nodeType = (optional: boolean): DynamicValueChoice => ({
    name: 'node_type',
    kind: 'contextualAttribute',
    role: 'node',
    variableId: 'nodeType',
    variableName: '',
    variableType: 'categorical',
    optional,
    numeric: false,
    unshowable: undefined,
    options: [PERSON, PLACE].map((caseKey) => ({
      caseKey,
      value: caseKey,
      label: undefined,
    })),
  });
  const before: LogicState = {
    kind: 'answers',
    conditionVersions: [],
    value: undefined,
    answerKeys: [],
  };

  it('has a case for each node type, and none for when it is not known, where the node is always there', () => {
    const state = logicWithValue(before, 'node_type', [nodeType(false)]);
    expect(state).toEqual({
      ...before,
      value: 'node_type',
      answerKeys: [PERSON, PLACE],
      alwaysKnown: true,
    });
    const { meta, keys } = conditionalTextOf(state, 'en');
    expect(keys).toEqual([PERSON, PLACE, 'otherwise']);
    expect(logicStateOf(meta, keys, [])).toEqual(state);
  });

  it('has a case for when there is no node, where there may be none', () => {
    const state = logicWithValue(before, 'node_type', [nodeType(true)]);
    expect(state).not.toHaveProperty('alwaysKnown');
    const { meta, keys } = conditionalTextOf(state, 'en');
    expect(keys).toEqual([PERSON, PLACE, 'otherwise', 'missing']);
    expect(logicStateOf(meta, keys, [])).toEqual(state);
  });

  it('forgets that one value is always known when another is chosen', () => {
    const state = logicWithValue(before, 'node_type', [nodeType(false)]);
    expect(logicWithValue(state, AGE, [])).not.toHaveProperty('alwaysKnown');
  });
});
