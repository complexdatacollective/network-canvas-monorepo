import { describe, expect, it } from 'vitest';

import {
  type Codebook,
  defaultNodeLabelParts,
  dynamicValueNameFor,
  type Variable,
} from '@codaco/protocol-validation';

import {
  attributesLabelMayShow,
  evaluateNodeLabel,
  labelPlan,
} from '../label.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import {
  attributeName,
  formattersIn,
  functionName,
  testId,
  testTypeId,
  testVariableId,
} from './textFixtures.ts';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const LABEL = testVariableId('label');
const ALIAS = testVariableId('alias');
const AGE = testVariableId('age');

const VARIABLES = {
  [ALIAS]: { name: 'alias', type: 'text' },
  [LABEL]: { name: 'label', type: 'text' },
  [NAME]: { name: 'person_name', type: 'text' },
  [AGE]: { name: 'age', type: 'number' },
} as Record<string, Variable>;

const personType = (extra: Record<string, unknown> = {}) => ({
  name: 'Person',
  color: 'node-color-seq-1',
  shape: { default: 'circle' },
  variables: VARIABLES,
  ...defaultNodeLabelParts(),
  ...extra,
});

const codebookWith = (definition: Record<string, unknown>) =>
  ({ node: { [PERSON]: definition } }) as unknown as Codebook;

const nodes = [
  { _uid: 'a', type: PERSON, attributes: {} },
  { _uid: 'b', type: PERSON, attributes: {} },
];

const labelOf = (
  attributes: Record<string, unknown>,
  definition: Record<string, unknown> = personType(),
  extra: Partial<Parameters<typeof evaluateNodeLabel>[0]> = {},
) =>
  evaluateNodeLabel({
    node: { _uid: 'b', type: PERSON, attributes },
    codebook: codebookWith(definition),
    locale: 'en',
    formatters: formattersIn(),
    network: createNetworkIndex(nodes),
    ...extra,
  });

describe('evaluateNodeLabel, with the default Label', () => {
  it('shows a name, then a label, then the node’s number', () => {
    expect(labelOf({ [NAME]: 'Ada', [LABEL]: 'A' }).text).toBe('Ada');
    expect(labelOf({ [LABEL]: 'The lab' }).text).toBe('The lab');
    expect(labelOf({ [ALIAS]: 'Ace' }).text).toBe('Node 2');
  });

  it('numbers a roster item that is not added yet by the number it is given', () => {
    expect(
      evaluateNodeLabel({
        node: { type: PERSON, attributes: {} },
        codebook: codebookWith(personType()),
        locale: 'en',
        formatters: formattersIn(),
        nodeNumber: 5,
      }).text,
    ).toBe('Node 5');
  });

  it('labels a node of a type without a Label as the default Label would', () => {
    const { label, conditions, functions, ...withoutLabel } = personType();
    expect(label && conditions && functions).toBeTruthy();
    expect(labelOf({ [NAME]: 'Ada' }, withoutLabel).text).toBe('Ada');
    expect(labelOf({}, withoutLabel).text).toBe('Node 2');
  });

  it('shows an encrypted name as the encrypted wording until it is decrypted', () => {
    const locked = labelOf({ [NAME]: [1, 2, 3] }, personType(), {
      readAttribute: (_role, variableId) =>
        variableId === NAME
          ? { kind: 'encrypted' }
          : { kind: 'value', value: undefined },
    });
    expect(locked).toEqual({
      text: 'Encrypted',
      showsEncrypted: true,
      waitingFor: [{ variableId: NAME }],
    });
    const open = labelOf({ [NAME]: [1, 2, 3] }, personType(), {
      readAttribute: (_role, variableId) =>
        variableId === NAME
          ? { kind: 'encrypted', plaintext: 'Ada' }
          : { kind: 'value', value: undefined },
    });
    expect(open).toEqual({ text: 'Ada', showsEncrypted: true, waitingFor: [] });
  });

  it('does not show an encrypted attribute that was never answered', () => {
    expect(
      labelOf({}, personType(), {
        readAttribute: () => ({ kind: 'encrypted' }),
      }),
    ).toEqual({ text: 'Node 2', showsEncrypted: false, waitingFor: [] });
  });

  it('shows nothing where the node has no Node number', () => {
    expect(
      evaluateNodeLabel({
        node: { type: PERSON, attributes: {} },
        codebook: codebookWith(personType()),
        locale: 'en',
        formatters: formattersIn(),
      }).text,
    ).toBe('');
    expect(
      evaluateNodeLabel({
        node: { type: PERSON, attributes: {} },
        codebook: codebookWith(personType()),
        locale: 'en',
        formatters: { ...formattersIn(), interfaceText: () => undefined },
        nodeNumber: 5,
      }).text,
    ).toBe('');
  });
});

describe('evaluateNodeLabel, with a researcher’s Label', () => {
  it('reads whether the node is the participant', () => {
    const IS_PARTICIPANT = testId('condition is the participant');
    const definition = personType({
      conditions: {
        [IS_PARTICIPANT]: {
          about: 'node',
          rules: [
            {
              type: 'participant',
              id: testId('rule is the participant'),
              options: { is: true },
            },
          ],
        },
      },
      label: {
        logic: 'conditions',
        cases: [
          {
            condition: IS_PARTICIPANT,
            when: 'met',
            wording: { everyLanguage: 'You' },
          },
        ],
        otherwise: { everyLanguage: 'Someone else' },
      },
    });
    expect(labelOf({}, definition, { participant: true }).text).toBe('You');
    expect(labelOf({}, definition, { participant: false }).text).toBe(
      'Someone else',
    );
    expect(labelOf({}, definition).text).toBe('Someone else');
  });

  it('shows nothing where the Label comes out blank', () => {
    const definition = personType({
      label: {
        logic: 'same',
        wording: { everyLanguage: `{${attributeName(ALIAS, 'node')}}` },
      },
    });
    expect(labelOf({}, definition)).toEqual({
      text: '',
      showsEncrypted: false,
      waitingFor: [],
    });
    expect(labelOf({ [ALIAS]: '  Ace \n  High ' }, definition).text).toBe(
      'Ace High',
    );
  });

  it('shows the dynamic attributes it contains, and stops where one shows itself', () => {
    const TITLE = testId('dynamic title');
    const LOOP = testId('dynamic loop');
    const title = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'node',
      id: TITLE,
    });
    const loop = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'node',
      id: LOOP,
    });
    const definition = personType({
      label: {
        logic: 'same',
        wording: { en: `**{${title}}** {${loop}}` },
      },
      dynamicAttributes: {
        [TITLE]: {
          name: 'title',
          logic: 'same',
          wording: { en: `Dr {${attributeName(ALIAS, 'node')}}` },
        },
        [LOOP]: {
          name: 'loop',
          logic: 'same',
          wording: { en: `and {${loop}}` },
        },
      },
    });
    expect(labelOf({ [ALIAS]: 'Ace' }, definition).text).toBe('Dr Ace and');
  });
});

describe('labelPlan', () => {
  it('says what the default Label reads', () => {
    const plan = labelPlan(personType());
    const parts = defaultNodeLabelParts();
    expect(plan.conditions).toEqual(Object.keys(parts.conditions));
    expect(plan.functions.toSorted()).toEqual(
      Object.keys(parts.functions).toSorted(),
    );
    expect(plan).toMatchObject({
      readsEdges: false,
      // Through "Node {number}".
      readsNodeOrder: true,
      readsCounts: false,
    });
    expect(plan.attributes).toEqual([NAME, LABEL]);
  });

  it('says what a Label reads through its functions', () => {
    const COUNT = testId('count');
    const LETTERS = testId('letters');
    const plan = labelPlan(
      personType({
        label: {
          logic: 'same',
          wording: { everyLanguage: `{${functionName(LETTERS)}}` },
        },
        functions: {
          [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
          [LETTERS]: {
            function: 'firstLetters',
            value: functionName(COUNT),
            count: 1,
          },
        },
      }),
    );
    expect(plan).toMatchObject({
      conditions: [],
      functions: [LETTERS, COUNT],
      readsEdges: false,
      readsNodeOrder: false,
      readsCounts: true,
      attributes: [],
    });
  });

  it('is worked out once for a node type', () => {
    const definition = personType();
    expect(labelPlan(definition)).toBe(labelPlan(definition));
  });
});

describe('attributesLabelMayShow', () => {
  it('lists the text attributes the default Label can find, exact names first', () => {
    const NAME_EXACT = testVariableId('exact name');
    expect(
      attributesLabelMayShow(personType(), {
        ...VARIABLES,
        [NAME_EXACT]: { name: 'Name', type: 'text' },
      }),
    ).toEqual([NAME_EXACT, NAME, LABEL]);
  });

  it('lists the attributes a researcher’s Label shows', () => {
    const INITIALS = testId('initials');
    expect(
      attributesLabelMayShow(
        personType({
          label: {
            logic: 'same',
            wording: {
              everyLanguage: `{${functionName(INITIALS)}} {${attributeName(AGE, 'node')}}`,
            },
          },
          functions: {
            [INITIALS]: {
              function: 'initials',
              value: attributeName(ALIAS, 'node'),
            },
          },
        }),
        VARIABLES,
      ),
    ).toEqual([AGE, ALIAS]);
  });
});
