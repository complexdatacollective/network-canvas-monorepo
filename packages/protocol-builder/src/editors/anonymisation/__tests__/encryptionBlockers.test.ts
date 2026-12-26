import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  CurrentProtocolSchema,
  type Stage,
} from '@codaco/protocol-validation';
import {
  attributeName,
  dynamicAttributeName,
  formOf,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';

import { functionValue } from '../../../testing/dynamicAttributeProtocol.ts';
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

const secret = { value: attributeName('node', SECRET) };
const written = {
  value: dynamicAttributeName('node', WRITTEN),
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
          [OTHER]: { name: 'other', type: 'text', component: 'Text' },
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
          [FUNCTION]: { function: 'initials', from: functionValue(INNER) },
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

  const sortedBy = (rule: Part, more: Part = {}) =>
    stageWith({
      type: 'OrdinalBin',
      prompts: [
        {
          id: testId('prompt'),
          text: { en: 'How often?' },
          binSortOrder: [
            { id: testId('sort rule'), direction: 'asc', ...rule },
          ],
        },
      ],
      ...more,
    });

  it('is a sort rule by a dynamic attribute or a function that reads its answers', () => {
    const codebook = codebookWith({
      person: { dynamicAttributes: { [WRITTEN]: WRITTEN_ATTRIBUTE } },
    });
    const byDynamicAttribute = sortedBy({ property: WRITTEN });
    expect(blockersOf({ stage: byDynamicAttribute, codebook })).toEqual({
      ...NOTHING,
      stageRules: [{ stage: byDynamicAttribute, count: 1 }],
    });
    const byFunction = sortedBy(
      { function: FUNCTION },
      { functions: INITIALS },
    );
    expect(blockersOf({ stage: byFunction })).toEqual({
      ...NOTHING,
      stageRules: [{ stage: byFunction, count: 1 }],
    });
  });

  it('is not a sort rule by the attribute itself, or by a function that does not read it', () => {
    expect(blockersOf({ stage: sortedBy({ property: SECRET }) })).toEqual(
      NOTHING,
    );
    expect(
      blockersOf({
        stage: sortedBy(
          { function: FUNCTION },
          {
            functions: {
              [FUNCTION]: { function: 'numberOfEdges', about: 'node' },
            },
          },
        ),
      }),
    ).toEqual(NOTHING);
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

  it('is a dynamic attribute that is not Text, directly or through another', () => {
    const DOUBLED = testId('dynamic attribute/doubled');
    const codebook = codebookWith({
      person: {
        dynamicAttributes: {
          [COUNTED]: {
            name: 'Counted',
            type: 'number',
            value: { value: attributeName('node', AMOUNT) },
          },
          [DOUBLED]: {
            name: 'Doubled',
            type: 'number',
            value: {
              value: dynamicAttributeName('node', COUNTED),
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
            value: { value: attributeName('node', OTHER) },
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
   * refuses, so the two are compared: what blocks nothing is accepted, and
   * what blocks something is refused because of the encryption.
   */
  describe('agrees with the schema', () => {
    const PLACE = testTypeId('place');
    /** An attribute of a place that has the name of the person's. */
    const PLACE_SECRET = testVariableId('place secret');
    const findSecret = {
      function: 'findAttribute',
      about: 'node',
      search: { text: 'secret' },
    };
    const RESULT = { [FUNCTION]: findSecret };
    const filterOf = (rule: unknown) => ({ filter: { rules: [rule] } });

    const LAYOUT = testVariableId('layout');
    /** A Sociogram with a sort rule. */
    const sortStage = (rule: Part): Part => ({
      type: 'Sociogram',
      layout: LAYOUT,
      background: { concentricCircles: 4, skewedTowardCenter: true },
      prompts: [
        {
          id: testId('prompt'),
          text: { en: 'Place them.' },
          sortOrder: [{ id: testId('sort rule'), direction: 'asc', ...rule }],
        },
      ],
    });

    const protocolOf = (stage: Part, person: Part) => {
      const { node, ...codebook } = codebookWith({ person });
      return {
        name: 'Encryption',
        schemaVersion: 9,
        localization: { defaultLocale: 'en', locales: ['en'] },
        codebook: {
          ...codebook,
          layouts: { [LAYOUT]: { name: 'Layout' } },
          node: {
            ...node,
            [PLACE]: {
              ...nodeTypeFixture({ name: 'Place' }),
              label: { en: 'Somewhere' },
              variables: { [PLACE_SECRET]: { name: 'secret', type: 'text' } },
            },
          },
        },
        stages: [
          {
            id: testId('anonymisation'),
            type: 'Anonymisation',
            label: 'Passphrase',
            explanationText: { en: 'Choose a passphrase.' },
          },
          {
            id: testId('about them'),
            label: 'About them',
            subject: { entity: 'node', types: [PERSON] },
            ...(stage.type === undefined && {
              type: 'AlterForm',
              form: formOf([
                {
                  id: testId('field'),
                  variable: OTHER,
                  prompt: { en: 'Other?' },
                },
              ]),
            }),
            ...stage,
          },
          {
            id: testId('finish'),
            type: 'FinishSession',
            label: '',
            mode: 'automatic',
            outcome: 'completed',
            finishedContent: { en: 'Thank you.' },
          },
        ],
      };
    };

    it.each<
      [
        what: string,
        blocked: boolean,
        parts: Readonly<{ stage?: Part; person?: Part; attribute?: string }>,
      ]
    >([
      ['nothing that reads it', false, {}],
      ['a filter that compares it', true, { stage: filterOf(nodeRule()) }],
      [
        'a filter that only tests whether it is answered',
        false,
        { stage: filterOf(nodeRule(SECRET, 'EXISTS')) },
      ],
      [
        'skip logic that compares it',
        true,
        { stage: { skipLogic: { action: 'SKIP', ...filterOf(nodeRule()) } } },
      ],
      [
        'a filter that compares a dynamic attribute with it',
        true,
        {
          stage: filterOf(nodeRule(WRITTEN)),
          person: { dynamicAttributes: { [WRITTEN]: WRITTEN_ATTRIBUTE } },
        },
      ],
      [
        'a dynamic attribute of type Text with it',
        false,
        { person: { dynamicAttributes: { [WRITTEN]: WRITTEN_ATTRIBUTE } } },
      ],
      [
        'a dynamic attribute of type Number with it',
        true,
        {
          attribute: AMOUNT,
          person: {
            dynamicAttributes: {
              [COUNTED]: {
                name: 'Counted',
                type: 'number',
                value: { value: attributeName('node', AMOUNT) },
              },
            },
          },
        },
      ],
      [
        'a condition that compares a function of it',
        true,
        {
          stage: { conditions: conditionOf(functionRule()), functions: RESULT },
        },
      ],
      [
        'a sort rule by it',
        false,
        { stage: sortStage({ property: SECRET, type: PERSON }) },
      ],
      [
        'a sort rule by a dynamic attribute with it',
        true,
        {
          stage: sortStage({ property: WRITTEN, type: PERSON }),
          person: { dynamicAttributes: { [WRITTEN]: WRITTEN_ATTRIBUTE } },
        },
      ],
      [
        'a sort rule by a function of it',
        true,
        {
          stage: {
            ...sortStage({ function: FUNCTION }),
            functions: INITIALS,
          },
        },
      ],
      // The stage is about people, so its text and conditions are never about
      // a place. A filter tests a node of any type.
      [
        'a condition that compares a function of the attribute with its name of the stage’s type',
        false,
        {
          attribute: PLACE_SECRET,
          stage: { conditions: conditionOf(functionRule()), functions: RESULT },
        },
      ],
      [
        'a filter that compares a function of the attributes with its name',
        true,
        {
          attribute: PLACE_SECRET,
          stage: { ...filterOf(functionRule()), functions: RESULT },
        },
      ],
    ])('about %s', (_what, blocked, { stage = {}, person = {}, attribute }) => {
      const id = attribute ?? SECRET;
      const refusalsOf = (protocol: ReturnType<typeof protocolOf>) =>
        CurrentProtocolSchema.safeParse(protocol).error?.issues.map(
          ({ message }) => message,
        ) ?? [];
      const protocol = protocolOf(stage, person);
      // Valid until the attribute is encrypted, so any refusal is for that.
      expect(refusalsOf(protocol)).toEqual([]);

      // Validated on the line above.
      const { codebook, stages } = CurrentProtocolSchema.parse(protocol);
      const blockers = encryptionBlockersOf(stages, codebook, id);
      expect(Object.values(blockers).some(({ length }) => length > 0)).toBe(
        blocked,
      );

      const encrypted = structuredClone(protocol);
      for (const { variables } of Object.values(encrypted.codebook.node)) {
        const variable = variables?.[id];
        if (variable !== undefined)
          Object.assign(variable, { encrypted: true });
      }
      const refusals = refusalsOf(encrypted);
      expect(refusals.length > 0, refusals.join('\n')).toBe(blocked);
    });
  });
});
