import { describe, expect, it } from 'vitest';

import {
  type Codebook,
  CurrentProtocolSchema,
  dynamicValueNameFor,
  type Stage,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { testId, testTypeId, testVariableId } from '../../../testing/testId.ts';
import { encryptionBlockersOf } from '../encryptionBlockers.ts';

const PERSON = testTypeId('person');
const FRIENDS = testTypeId('friends');
/** The attributes that are to be encrypted: one of text, and one a number. */
const SECRET = testVariableId('secret');
const AMOUNT = testVariableId('amount');
const OTHER = testVariableId('other');
const WRITTEN = testId('dynamic attribute/written');
const COUNTED = testId('dynamic attribute/counted');
const CONDITION = testId('condition');
const FUNCTION = testId('function');
const INNER = testId('function/inner');

const ofNode = (variableId: string) =>
  dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId });
const secret = { value: ofNode(SECRET) };
const ofFunction = (id: string) => ({
  value: dynamicValueNameFor({ kind: 'function', id }),
});
const written = {
  value: dynamicValueNameFor({
    kind: 'dynamicAttribute',
    role: 'node',
    id: WRITTEN,
  }),
};

type Part = Readonly<Record<string, unknown>>;

/** The dynamic attribute of a person that is the answer to be encrypted. */
const WRITTEN_ATTRIBUTE = { name: 'Written', type: 'text', value: secret };

const codebookWith = ({
  person = {},
  friends = {},
  ego,
  interview,
}: Readonly<{
  person?: Part;
  friends?: Part;
  ego?: Part;
  interview?: Part;
}> = {}): Codebook =>
  ({
    node: {
      [PERSON]: {
        ...nodeTypeFixture({ name: 'Person' }),
        label: { en: 'Somebody' },
        variables: {
          [SECRET]: { name: 'secret', type: 'text' },
          [AMOUNT]: { name: 'amount', type: 'number' },
          [OTHER]: { name: 'other', type: 'text' },
        },
        ...person,
      },
    },
    edge: {
      [FRIENDS]: { name: 'Friends', color: 'edge-color-seq-1', ...friends },
    },
    ...(ego !== undefined && { ego }),
    ...(interview !== undefined && { interview }),
    // A test gives only what it is about, not a whole valid codebook.
  }) as Codebook;

const nodeRule = (
  attribute: string = SECRET,
  operator = 'EXACTLY',
  id = 'rule',
) => ({
  id: testId(id),
  type: 'node',
  options: {
    type: PERSON,
    attribute,
    operator,
    ...(operator !== 'EXISTS' && { value: 'A' }),
  },
});
const functionRule = (operator = 'EXACTLY') => ({
  id: testId('function rule'),
  type: 'function',
  options: {
    function: FUNCTION,
    operator,
    ...(operator !== 'EXISTS' && { value: 'A' }),
  },
});
const conditionOf = (rule: unknown, about?: string) => ({
  [CONDITION]: { ...(about !== undefined && { about }), rules: [rule] },
});
const INITIALS = { [FUNCTION]: { function: 'initials', from: secret } };

const stageWith = (fields: Part): Stage =>
  ({
    id: testId('stage'),
    type: 'NameGenerator',
    label: 'Names',
    subject: { entity: 'node', types: [PERSON] },
    form: { fields: [] },
    prompts: [{ id: testId('prompt'), text: { en: 'Who?' } }],
    ...fields,
    // A test gives only what it is about, not a whole valid stage.
  }) as unknown as Stage;

const NOTHING = {
  stageRules: [],
  ownerRules: [],
  stageFunctions: [],
  ownerFunctions: [],
  dynamicAttributes: [],
};

const blockersOf = ({
  stage,
  codebook = codebookWith(),
  attribute = SECRET,
}: Readonly<{ stage?: Stage; codebook?: Codebook; attribute?: string }>) =>
  encryptionBlockersOf(stage === undefined ? [] : [stage], codebook, attribute);

const rosterFields = { type: 'NameGeneratorQuickAdd', quickAdd: SECRET };

describe('what keeps an attribute from being encrypted', () => {
  it.each<[string, Part]>([
    [
      'the skip logic of a stage',
      { skipLogic: { action: 'SKIP', filter: { rules: [nodeRule()] } } },
    ],
    ['the filter of a stage', { filter: { rules: [nodeRule()] } }],
    [
      'the filter of a side panel',
      {
        ...rosterFields,
        panels: [
          {
            id: testId('panel'),
            title: { en: 'People' },
            dataSource: 'existing',
            filter: { rules: [nodeRule()] },
          },
        ],
      },
    ],
    [
      'the filter of a preset',
      {
        type: 'Narrative',
        presets: [
          {
            id: testId('preset'),
            label: 'One',
            filter: { rules: [nodeRule()] },
          },
        ],
      },
    ],
    [
      'a condition of a stage, about a node',
      { conditions: conditionOf(nodeRule(), 'node') },
    ],
    [
      'a function that a condition of a stage compares',
      { conditions: conditionOf(functionRule()), functions: INITIALS },
    ],
    [
      'a function that the skip logic of a stage compares',
      {
        skipLogic: { action: 'SKIP', filter: { rules: [functionRule()] } },
        functions: INITIALS,
      },
    ],
    [
      'a function of a function that a condition of a stage compares',
      {
        conditions: conditionOf(functionRule()),
        functions: {
          [FUNCTION]: { function: 'initials', from: ofFunction(INNER) },
          [INNER]: {
            function: 'firstLetters',
            from: secret,
            count: { number: 2 },
          },
        },
      },
    ],
  ])('is a rule in %s that compares its answers', (_place, fields) => {
    const stage = stageWith(fields);
    expect(blockersOf({ stage })).toEqual({
      ...NOTHING,
      stageRules: [{ stage, count: 1 }],
    });
  });

  it('is a rule that compares a dynamic attribute with its answers', () => {
    const codebook = codebookWith({
      person: { dynamicAttributes: { [WRITTEN]: WRITTEN_ATTRIBUTE } },
    });
    const direct = stageWith({ filter: { rules: [nodeRule(WRITTEN)] } });
    expect(blockersOf({ stage: direct, codebook }).stageRules).toEqual([
      { stage: direct, count: 1 },
    ]);
    const throughFunction = stageWith({
      conditions: conditionOf(functionRule()),
      functions: { [FUNCTION]: { function: 'initials', from: written } },
    });
    expect(blockersOf({ stage: throughFunction, codebook }).stageRules).toEqual(
      [{ stage: throughFunction, count: 1 }],
    );
  });

  it('counts every rule of a stage', () => {
    const stage = stageWith({
      filter: { join: 'OR', rules: [nodeRule(), nodeRule(AMOUNT)] },
      conditions: conditionOf(nodeRule(SECRET, 'EXACTLY', 'other'), 'node'),
    });
    expect(blockersOf({ stage }).stageRules).toEqual([{ stage, count: 2 }]);
  });

  // The schema lets the conditions of an owner test only that owner and the
  // interview, and refuses these rules in the others for that reason too. The
  // count does not rely on that.
  it.each([
    [
      'a node type',
      { entity: 'node', type: PERSON },
      { person: { conditions: conditionOf(nodeRule(), 'node') } },
    ],
    [
      'an edge type',
      { entity: 'edge', type: FRIENDS },
      { friends: { conditions: conditionOf(nodeRule()) } },
    ],
    [
      'the participant',
      { entity: 'ego' },
      { ego: { conditions: conditionOf(nodeRule()) } },
    ],
    [
      'the interview',
      { entity: 'interview' },
      { interview: { conditions: conditionOf(nodeRule()) } },
    ],
    [
      'a node type, through a function',
      { entity: 'node', type: PERSON },
      {
        person: {
          conditions: conditionOf(functionRule()),
          functions: INITIALS,
        },
      },
    ],
  ] as const)('is a rule in a condition of %s', (_owner, owner, parts) => {
    expect(blockersOf({ codebook: codebookWith(parts) })).toEqual({
      ...NOTHING,
      ownerRules: [{ owner, count: 1 }],
    });
  });

  it('is a function that uses its answers to decide what it reads', () => {
    const functions = {
      [FUNCTION]: {
        function: 'firstLetters',
        from: { value: ofNode(SECRET) },
        count: { value: ofNode(AMOUNT) },
      },
    };
    const stage = stageWith({ functions });
    expect(blockersOf({ stage, attribute: AMOUNT })).toEqual({
      ...NOTHING,
      stageFunctions: [stage],
    });
    expect(
      blockersOf({
        codebook: codebookWith({ person: { functions } }),
        attribute: AMOUNT,
      }),
    ).toEqual({
      ...NOTHING,
      ownerFunctions: [{ entity: 'node', type: PERSON }],
    });
    // Its result is encrypted text, which can be shown.
    expect(blockersOf({ stage, attribute: SECRET })).toEqual(NOTHING);
  });

  it('is a dynamic attribute that is not Text, directly or through another', () => {
    const DOUBLED = testId('dynamic attribute/doubled');
    const codebook = codebookWith({
      person: {
        dynamicAttributes: {
          [COUNTED]: {
            name: 'Counted',
            type: 'number',
            value: { value: ofNode(AMOUNT) },
          },
          [DOUBLED]: {
            name: 'Doubled',
            type: 'number',
            value: {
              value: dynamicValueNameFor({
                kind: 'dynamicAttribute',
                role: 'node',
                id: COUNTED,
              }),
            },
          },
          [WRITTEN]: WRITTEN_ATTRIBUTE,
        },
      },
    });
    expect(blockersOf({ codebook, attribute: AMOUNT })).toEqual({
      ...NOTHING,
      dynamicAttributes: ['Counted', 'Doubled'],
    });
    // One of type Text shows the encrypted answer.
    expect(blockersOf({ codebook, attribute: SECRET })).toEqual(NOTHING);
  });

  it('is nothing that reads it only to test whether it is answered, however it is compared', () => {
    const present = {
      name: 'Written',
      type: 'text',
      value: {
        cases: [
          {
            conditionId: CONDITION,
            when: 'met',
            value: { value: ofNode(OTHER) },
          },
        ],
      },
    };
    const codebook = codebookWith({
      person: {
        dynamicAttributes: { [WRITTEN]: present },
        conditions: conditionOf(nodeRule(SECRET, 'EXISTS'), 'node'),
      },
    });
    const stage = stageWith({
      filter: { rules: [nodeRule(WRITTEN)] },
      conditions: conditionOf(functionRule()),
      functions: { [FUNCTION]: { function: 'initials', from: written } },
    });
    expect(blockersOf({ stage, codebook })).toEqual(NOTHING);
    // The answer that the dynamic attribute gives is compared.
    expect(
      blockersOf({ stage, codebook, attribute: OTHER }).stageRules,
    ).toEqual([{ stage, count: 2 }]);
  });

  it('is nothing that only tests whether it is answered', () => {
    const stage = stageWith({
      filter: { rules: [nodeRule(SECRET, 'EXISTS')] },
      skipLogic: {
        action: 'SKIP',
        filter: { rules: [nodeRule(WRITTEN, 'EXISTS')] },
      },
      conditions: conditionOf(functionRule('EXISTS')),
      functions: INITIALS,
    });
    const present = {
      name: 'Present',
      type: 'boolean',
      conditionId: CONDITION,
    };
    const codebook = codebookWith({
      person: {
        dynamicAttributes: { [WRITTEN]: WRITTEN_ATTRIBUTE, [COUNTED]: present },
        conditions: conditionOf(nodeRule(SECRET, 'EXISTS'), 'node'),
      },
    });
    expect(blockersOf({ stage, codebook })).toEqual(NOTHING);
  });

  /**
   * The switch exists so that it cannot write a protocol that the schema
   * refuses, so the two are compared: what blocks nothing is accepted.
   */
  it('agrees with the schema', () => {
    const encrypted = (codebook: Codebook, id: string) => {
      const next = structuredClone(codebook);
      const variable = next.node?.[PERSON]?.variables?.[id];
      if (variable === undefined) throw new Error('No such attribute.');
      Object.assign(variable, { encrypted: true });
      return next;
    };
    const refusals = (codebook: Codebook) => {
      const result = CurrentProtocolSchema.safeParse({
        name: 'Encryption',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook,
        stages: [
          {
            id: testId('anonymisation'),
            type: 'Anonymisation',
            label: 'Passphrase',
            items: [],
          },
        ],
      });
      return result.success
        ? []
        : result.error.issues.map(({ message }) => message);
    };
    const accepted = codebookWith({
      person: {
        dynamicAttributes: { [WRITTEN]: WRITTEN_ATTRIBUTE },
      },
    });
    const refused = codebookWith({
      person: {
        dynamicAttributes: {
          [COUNTED]: {
            name: 'Counted',
            type: 'number',
            value: { value: ofNode(AMOUNT) },
          },
        },
      },
    });
    const about = (messages: readonly string[]) =>
      messages.filter((message) => /encrypt/i.test(message));
    expect(blockersOf({ codebook: accepted })).toEqual(NOTHING);
    expect(about(refusals(encrypted(accepted, SECRET)))).toEqual([]);
    expect(
      blockersOf({ codebook: refused, attribute: AMOUNT }).dynamicAttributes,
    ).toEqual(['Counted']);
    expect(about(refusals(encrypted(refused, AMOUNT)))).not.toEqual([]);
  });
});
