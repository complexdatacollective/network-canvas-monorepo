import { describe, expect, it } from 'vitest';

import type { Stage, StructuralCodebook } from '@codaco/protocol-validation';
import { dynamicValueNameFor } from '@codaco/protocol-validation';

import { testId } from '../../../__tests__/testId.ts';
import { reachableStagesForFeasibility } from '../reachableStages.ts';

const NICKNAME = testId('nickname');
const TODAY = testId('function/today');
const EGO_TODAY = testId('dynamic/ego-today');
const INTERVIEW_TODAY = testId('dynamic/interview-today');

const today = {
  name: 'today',
  type: 'datetime',
  value: { value: dynamicValueNameFor({ kind: 'function', id: TODAY }) },
} as const;
const functions = { [TODAY]: { function: 'today' } } as const;

const codebook: StructuralCodebook = {
  ego: {
    variables: { [NICKNAME]: { name: 'nickname', type: 'text' } },
    functions,
    dynamicAttributes: { [EGO_TODAY]: today },
  },
  interview: { functions, dynamicAttributes: { [INTERVIEW_TODAY]: today } },
};

/** A stage that is shown only when the value that its rule names exists. */
const shownWhenExists = (
  type: 'ego' | 'interview' | 'function',
  names: Record<string, string>,
): Stage =>
  ({
    id: testId('stage'),
    label: 'Stage',
    type: 'Information',
    functions,
    skipLogic: {
      action: 'SHOW',
      filter: {
        rules: [
          {
            type,
            id: testId('rule'),
            options: { ...names, operator: 'EXISTS' },
          },
        ],
      },
    },
  }) as unknown as Stage;

const isReachable = (stage: Stage) =>
  reachableStagesForFeasibility(codebook, [stage], true).length === 1;

describe('reachableStagesForFeasibility', () => {
  it('leaves out a stage that needs an answer that no earlier form asks', () => {
    expect(isReachable(shownWhenExists('ego', { attribute: NICKNAME }))).toBe(
      false,
    );
  });

  it('keeps a stage whose rule reads a dynamic attribute or a function, which no form asks but may have a value', () => {
    expect(isReachable(shownWhenExists('ego', { attribute: EGO_TODAY }))).toBe(
      true,
    );
    expect(
      isReachable(shownWhenExists('interview', { attribute: INTERVIEW_TODAY })),
    ).toBe(true);
    expect(isReachable(shownWhenExists('function', { function: TODAY }))).toBe(
      true,
    );
  });
});
