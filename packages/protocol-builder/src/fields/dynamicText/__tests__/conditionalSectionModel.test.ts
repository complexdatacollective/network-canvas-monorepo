import { describe, expect, it } from 'vitest';

import { attributeName } from '@codaco/protocol-validation/testing';

import {
  conditionalSectionOf,
  numberCasesIn,
} from '../conditionalSectionModel.ts';
import type { LogicState } from '../logicModel.ts';

const GENDER = attributeName('node', '33333333-3333-4333-8333-333333333333');
const AGE = attributeName('node', '44444444-4444-4444-8444-444444444444');

describe('the order of the cases', () => {
  const keysOf = (state: LogicState, locale: string) =>
    conditionalSectionOf(state, locale).cases.map(({ key }) => key);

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
    const number: LogicState = {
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
    const cases = ['zero', 'one', 'other'].map((key) => ({
      key,
      meta: null,
    }));
    expect(numberCasesIn(AGE, cases, 'en').map(({ key }) => key)).toEqual([
      'one',
      'zero',
      'other',
      'missing',
    ]);
  });
});
