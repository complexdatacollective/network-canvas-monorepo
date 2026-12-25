import { describe, expect, it } from 'vitest';

import {
  type ContentNodes,
  dynamicValueNameFor,
  type LocalizedString,
  printContentDocument,
  type Stage,
  TRUE_CASE,
} from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../__tests__/englishForms.ts';
import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';

// A Name Generator prompt can give each new person a value for a variable
// that the stage's form also asks. The interview stores the form's answers
// over the prompt's values (`NodeForm` in @codaco/interview adds the person
// with `{ ...promptValues, ...answers }`), so the form's answer is the value,
// and the prompt's value stays only where the form leaves that field without
// an answer.

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1);

const PERSON = 'person';
const CLOSE = testId('close');
const SHOW = testId('show');

const en = (text: string): LocalizedString => ({ en: text });

const field = (variable: string) =>
  ({ kind: 'field', fieldId: `field-${variable}` }) as const;

const codebook: Codebook = {
  node: {
    [PERSON]: {
      color: 'node-color-seq-1',
      variables: {
        [CLOSE]: { name: 'close', type: 'boolean', component: 'Boolean' },
        [SHOW]: { name: 'show', type: 'boolean', component: 'Boolean' },
      },
    },
  },
  edge: {},
} as Codebook;

/** A conditional section that shows `content` only when SHOW is true. */
const whenShown = (content: ContentNodes): ContentNodes[number] => ({
  kind: 'logic',
  logic: {
    kind: 'answers',
    value: dynamicValueNameFor({
      kind: 'attribute',
      role: 'node',
      variableId: SHOW,
    }),
    missing: [],
    versions: [{ caseKey: TRUE_CASE, content }],
    other: [],
  },
});

/** A Name Generator whose prompt gives CLOSE the value `true`. */
const nameGenerator = (content: ContentNodes, variables: string[]): Stage =>
  ({
    id: 'stage-ng',
    type: 'NameGenerator',
    label: 'People',
    subject: { entity: 'node', types: [PERSON] },
    form: {
      content: en(printContentDocument(content)),
      fields: variables.map((variable) => ({
        id: `field-${variable}`,
        variable,
        prompt: en('Question'),
      })),
    },
    prompts: [
      {
        id: 'prompt-ng',
        text: en('Who is close to you?'),
        additionalAttributes: [{ id: 'given', variable: CLOSE, value: true }],
      },
    ],
    behaviours: { minNodes: 4, maxNodes: 4 },
  }) as unknown as Stage;

const peopleOf = (stage: Stage) =>
  SEEDS.flatMap(
    (seed) =>
      generateNetwork({ ...ENGLISH_FORMS, codebook, stages: [stage], seed })
        .network.nodes,
  ).map((node) => node[entityAttributesProperty]);

describe('a prompt value for a variable that the form also asks', () => {
  it("is replaced by the form's answer where the form always shows the field", () => {
    const people = peopleOf(nameGenerator([field(CLOSE)], [CLOSE]));

    // The form answers CLOSE freely, so some people answer No, which the
    // prompt's value alone never gives.
    expect(people.some((person) => person[CLOSE] === false)).toBe(true);
    expect(people.some((person) => person[CLOSE] === true)).toBe(true);
  });

  it("is replaced by the form's answer only where a conditional section shows the field, and stays where it is hidden", () => {
    const people = peopleOf(
      nameGenerator([field(SHOW), whenShown([field(CLOSE)])], [SHOW, CLOSE]),
    );

    const hidden = people.filter((person) => person[SHOW] !== true);
    const shown = people.filter((person) => person[SHOW] === true);
    expect(hidden.length).toBeGreaterThan(0);
    expect(shown.length).toBeGreaterThan(0);
    // The form hides the field, so it gives no answer and the prompt's value
    // stays.
    expect(hidden.every((person) => person[CLOSE] === true)).toBe(true);
    expect(shown.some((person) => person[CLOSE] === false)).toBe(true);
  });

  it('stays where the form does not ask the variable', () => {
    const people = peopleOf(nameGenerator([field(SHOW)], [SHOW]));

    expect(people.length).toBeGreaterThan(0);
    expect(people.every((person) => person[CLOSE] === true)).toBe(true);
  });
});
