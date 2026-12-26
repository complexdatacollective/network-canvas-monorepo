import { expect, userEvent, waitFor } from 'storybook/test';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { Codebook } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import type { LogicState } from '../fields/dynamicText/logicModel.ts';
import type { ConditionScope } from '../rules/conditionScope.ts';
import type { RuleDraft } from '../rules/rule.ts';

/**
 * What the stories of the settings of logic share: a node type with an
 * attribute of each kind that logic can read, and cases by rules about it.
 */

const PERSON = testTypeId('person');
const EMPLOYMENT = testVariableId('employment');
const PART_TIME = 'part_time';

const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({
      name: 'Person',
      variables: {
        [EMPLOYMENT]: {
          name: 'employment',
          type: 'categorical',
          options: [
            {
              id: testId('story/option/part-time'),
              value: PART_TIME,
              label: { en: 'Part time' },
            },
            {
              id: testId('story/option/full-time'),
              value: 'full_time',
              label: { en: 'Full time' },
            },
          ],
        },
        [testVariableId('age')]: { name: 'age', type: 'number' },
      },
    }),
  },
};

export const PERSON_SCOPE: ConditionScope = {
  aboutChoices: ['node'],
  codebook: CODEBOOK,
  subject: { entity: 'node', type: PERSON },
  allowEgoRules: false,
};

export const SHORT_RULE = 'employment is Part time';

/** The button that opens `SHORT_RULE`, whose name says what the pill is. */
export const EDIT_SHORT_RULE =
  'Edit rule: employment (attribute type: Categorical) is Part time';

/** The rules that are drawn in `root` (`RulePreview`). */
export const rulesIn = (root: ParentNode): HTMLElement[] =>
  Array.from(root.querySelectorAll<HTMLElement>('[data-rule-preview]'));

const partTimeRule = (key: string): RuleDraft => ({
  id: testId(`story/rule/${key}`),
  type: 'node',
  options: {
    type: PERSON,
    attribute: EMPLOYMENT,
    operator: 'EXACTLY',
    value: [PART_TIME],
  },
});

/** `count` cases by rules, each with `rules` rules that read `SHORT_RULE`. */
export const casesByRules = (count: number, rules = 1) => {
  const ids = Array.from({ length: count }, (_, index) =>
    testId(`story/condition/case-${index}`),
  );
  const state: LogicState = {
    kind: 'rules',
    conditionVersions: ids.map((conditionId, index) => ({
      conditionId,
      when: index % 2 === 0 ? 'met' : 'notMet',
    })),
    value: undefined,
    answerKeys: [],
  };
  const conditions = Object.fromEntries(
    ids.map((id) => [
      id,
      {
        about: 'node',
        ...(rules > 1 && { join: 'AND' }),
        rules: Array.from({ length: rules }, (_, index) =>
          partTimeRule(`${id}/${index}`),
        ),
      },
    ]),
  );
  return { state, conditions };
};

/** How many lines the words of `element` are drawn on, those in pills included. */
export const linesOf = (element: HTMLElement): number => {
  const range = element.ownerDocument.createRange();
  range.selectNodeContents(element);
  const middles: number[] = [];
  for (const { top, height, width } of range.getClientRects()) {
    const middle = top + height / 2;
    if (width > 0 && !middles.some((each) => Math.abs(each - middle) < 8)) {
      middles.push(middle);
    }
  }
  return middles.length;
};

/** The outline of a control with focus: 2 pixels wide, 3 away from it. */
const FOCUS_RING = 5;

/**
 * Whether the whole of `control`, with the ring that it has when it has
 * focus, is inside everything around it that clips what it contains.
 */
export const expectNotClipped = async (control: HTMLElement) => {
  const box = control.getBoundingClientRect();
  await expect(box.height).toBeGreaterThan(0);
  const { defaultView } = control.ownerDocument;
  if (defaultView === null) throw new Error('No window');
  let clips = 0;
  for (
    let around = control.parentElement;
    around !== null;
    around = around.parentElement
  ) {
    if (defaultView.getComputedStyle(around).overflowY === 'visible') continue;
    clips += 1;
    const top = around.getBoundingClientRect().top + around.clientTop;
    await expect(box.top - FOCUS_RING).toBeGreaterThanOrEqual(top - 0.5);
    await expect(box.bottom + FOCUS_RING).toBeLessThanOrEqual(
      top + around.clientHeight + 0.5,
    );
  }
  // With nothing that clips, there is nothing to prove.
  await expect(clips).toBeGreaterThan(0);
};

/** Presses the page beside the dialog that is open over it. */
export const pressBesideDialog = async (page: Document) => {
  const backdrop = await waitFor(() => {
    const corner = page.elementFromPoint(2, 2);
    if (
      corner === null ||
      corner.closest('[data-base-ui-portal]') === null ||
      corner.closest('[role="dialog"]') !== null
    ) {
      throw new Error('No dialog covers the page');
    }
    return corner;
  });
  await userEvent.click(backdrop);
};
