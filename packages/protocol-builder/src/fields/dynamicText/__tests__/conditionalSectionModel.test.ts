import { describe, expect, it } from 'vitest';

import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { conditionVersionKey } from '../../../localization/messageDocument.ts';
import {
  carriedCases,
  contentAfterChange,
  type ConditionalSectionState,
  conditionalSectionOf,
  numberBranchesIn,
} from '../conditionalSectionModel.ts';

const RULES_A = conditionVersionKey('11111111-1111-4111-8111-111111111111');
const RULES_B = conditionVersionKey('22222222-2222-4222-8222-222222222222');

const attribute = (id: string) =>
  dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId: id });
const GENDER = attribute('33333333-3333-4333-8333-333333333333');
const AGE = attribute('44444444-4444-4444-8444-444444444444');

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
  const answers: ConditionalSectionState = {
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

describe('the order of the cases', () => {
  const keysOf = (state: ConditionalSectionState, locale: string) =>
    conditionalSectionOf(state, locale).branches.map(({ key }) => key);

  it('is the answers, any other answer, then not known', () => {
    expect(
      keysOf(
        {
          kind: 'answers',
          conditionVersions: [],
          value: GENDER,
          answerKeys: ['woman', 'man'],
        },
        'en',
      ),
    ).toEqual(['woman', 'man', 'otherwise', 'missing']);
  });

  it('is the forms of a number, any other number, then not known', () => {
    const number: ConditionalSectionState = {
      kind: 'number',
      conditionVersions: [],
      value: AGE,
      answerKeys: [],
    };
    expect(keysOf(number, 'en')).toEqual(['one', 'other', 'missing']);
    expect(keysOf(number, 'ar')).toEqual([
      'zero',
      'one',
      'two',
      'few',
      'many',
      'other',
      'missing',
    ]);
  });

  it('puts a form that the language does not use before any other number', () => {
    const branches = ['zero', 'one', 'other'].map((key) => ({
      key,
      meta: null,
    }));
    expect(numberBranchesIn(AGE, branches, 'en').map(({ key }) => key)).toEqual(
      ['one', 'zero', 'other', 'missing'],
    );
  });
});
