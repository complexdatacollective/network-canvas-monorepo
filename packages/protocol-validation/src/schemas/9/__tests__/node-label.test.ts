import { describe, expect, it } from 'vitest';

import {
  testId,
  testVariableId,
  withTestIds,
} from '../../../__tests__/testIds.ts';
import { CONTENT_DOCUMENT_PROBLEMS } from '../../../localization/contentDocumentProblems.ts';
import { ConditionSchema } from '../conditions.ts';
import {
  defaultNodeLabel,
  englishNodeLabelWording,
} from '../default-node-label.ts';
import {
  dynamicValueNameFor,
  optionCaseKey,
  parseDynamicValueName,
} from '../dynamic-values.ts';
import { ProtocolSchemaV9 } from '../schema.ts';
import {
  PERSON,
  problemsOf,
  protocolWithDefinitions,
} from './codebookFixtures.ts';
import { completeProtocol } from './complete-localized-protocol.ts';

const BIG_ID = testId('big');
const BIG = dynamicValueNameFor({ kind: 'condition', conditionId: BIG_ID });
const CATEGORY = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('category'),
});
const NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('name'),
});
const FRIEND = optionCaseKey(
  testId(`option/${testVariableId('category')}/friend`),
);
const LABEL_PATH = `codebook.node.${PERSON}.label`;

/** The problems of the base protocol whose person type has `person`. */
const personProblems = (person: Readonly<Record<string, unknown>>) =>
  problemsOf(protocolWithDefinitions({ person }));

/** A condition of the person type: whether its node has a name. */
const named = {
  about: 'node',
  rules: [
    {
      type: 'node',
      id: testId('r1'),
      options: {
        type: PERSON,
        attribute: testVariableId('name'),
        operator: 'EXISTS',
      },
    },
  ],
};

describe('condition names', () => {
  it('round-trips a condition name', () => {
    expect(parseDynamicValueName(BIG)).toEqual({
      kind: 'condition',
      conditionId: BIG_ID,
    });
  });

  it('names nothing for a condition without an id', () => {
    expect(parseDynamicValueName('condition_')).toBeUndefined();
  });
});

describe('ConditionSchema', () => {
  const nodeRule = (id: string) => ({
    type: 'node',
    id: testId(id),
    options: { type: 'place', attribute: 'nameVar', operator: 'EXISTS' },
  });

  it('accepts an edge count against a number, and the most without one', () => {
    expect(
      ConditionSchema.safeParse({
        about: 'node',
        join: 'OR',
        rules: [
          {
            type: 'edge',
            id: testId('a'),
            options: { type: 'near', count: 'GREATER_THAN', value: 2 },
          },
          { type: 'edge', id: testId('b'), options: { count: 'MOST' } },
        ],
      }).success,
    ).toBe(true);
  });

  it.each([
    ['a number with the most', { count: 'MOST', value: 1 }],
    ['no number with a comparison', { count: 'EXACTLY' }],
    ['a fraction of an edge', { count: 'EXACTLY', value: 1.5 }],
  ])('refuses %s', (_, options) => {
    expect(
      ConditionSchema.safeParse({
        about: 'node',
        rules: [{ type: 'edge', id: testId('a'), options }],
      }).success,
    ).toBe(false);
  });

  it('requires a join for several rules, and what a node rule is about', () => {
    expect(
      ConditionSchema.safeParse({
        about: 'node',
        rules: [nodeRule('a'), nodeRule('b')],
      }).success,
    ).toBe(false);
    expect(ConditionSchema.safeParse({ rules: [nodeRule('a')] }).success).toBe(
      false,
    );
  });
});

describe('a node type’s label', () => {
  it('is required on every node type', () => {
    const protocol = protocolWithDefinitions();
    const nodeTypes: Record<string, Record<string, unknown>> = protocol.codebook
      .node;
    delete nodeTypes[PERSON]?.label;
    expect(problemsOf(protocol)).toEqual([
      expect.objectContaining({ path: LABEL_PATH }),
    ]);
  });

  it('may be the starting label', () => {
    expect(personProblems(defaultNodeLabel(englishNodeLabelWording()))).toEqual(
      [],
    );
  });

  it('may choose its words with conditional text, by an attribute and by a condition of the type', () => {
    expect(
      personProblems({
        conditions: { [BIG_ID]: named },
        label: {
          en: `{${CATEGORY}, select, missing {} ${FRIEND} {🤝 } other {}}{${BIG}, select, true {{${NAME}}} other {Someone}}`,
        },
      }),
    ).toEqual([]);
  });

  it('refuses a choice inside its text that is not conditional text', () => {
    expect(
      personProblems({
        label: {
          en: `{${CATEGORY}, select, ${FRIEND} {🤝 } other {}}{${NAME}}`,
        },
      }),
    ).toEqual([
      expect.objectContaining({
        path: `${LABEL_PATH}.en`,
        message: CONTENT_DOCUMENT_PROBLEMS.inlineChoice,
      }),
    ]);
  });

  it('refuses a condition of its type whose id is not a UUID', () => {
    expect(
      personProblems({ label: { en: 'x' }, conditions: { big: named } }),
    ).toEqual([
      expect.objectContaining({
        path: `codebook.node.${PERSON}.conditions.big`,
        message:
          'The condition id "big" is not a UUID. Every condition id must be a UUID.',
      }),
    ]);
  });

  it('refuses showing a condition as words', () => {
    expect(
      personProblems({
        conditions: { [BIG_ID]: named },
        label: { en: `{${BIG}}` },
      }),
    ).toEqual([
      expect.objectContaining({
        path: `${LABEL_PATH}.en`,
        message:
          'Conditional text cannot be shown as words. It chooses which version of the wording is shown. Give the wording a version for when its rules are met and a version for when they are not.',
      }),
    ]);
  });
});

describe('a protocol whose text chooses between versions by conditions', () => {
  type Draft = ReturnType<typeof completeProtocol>;
  const isPlainText = (variable: unknown) =>
    typeof variable === 'object' &&
    variable !== null &&
    Reflect.get(variable, 'type') === 'text' &&
    Reflect.get(variable, 'encrypted') !== true;

  const fixture = () => {
    const protocol: Draft = withTestIds(completeProtocol());
    const nodeTypes: Record<string, { variables?: Record<string, unknown> }> =
      protocol.codebook.node;
    const nodeType = Object.keys(nodeTypes).find((id) =>
      Object.values(nodeTypes[id]?.variables ?? {}).some(isPlainText),
    );
    if (nodeType === undefined) throw new Error('No node type with text');
    const textVariable = Object.entries(
      nodeTypes[nodeType]?.variables ?? {},
    ).find(([, variable]) => isPlainText(variable))?.[0];
    const [edgeType] = Object.keys(protocol.codebook.edge);
    const [egoVariable] = Object.keys(protocol.codebook.ego.variables);
    if (
      textVariable === undefined ||
      edgeType === undefined ||
      egoVariable === undefined
    ) {
      throw new Error('The fixture lacks an attribute or an edge type');
    }
    const setLabel = ({ label, conditions }: ReturnType<typeof labelWith>) => {
      Reflect.set(nodeTypes[nodeType] ?? {}, 'label', label);
      Reflect.set(nodeTypes[nodeType] ?? {}, 'conditions', conditions);
    };
    return {
      protocol,
      nodeType,
      textVariable,
      edgeType,
      egoVariable,
      setLabel,
    };
  };

  const issuePathsOf = (protocol: unknown) => {
    const result = ProtocolSchemaV9.safeParse(protocol);
    return result.success
      ? []
      : result.error.issues.map((issue) => issue.path.join('.'));
  };

  const NAMED_ID = testId('named');
  const NAMED = dynamicValueNameFor({
    kind: 'condition',
    conditionId: NAMED_ID,
  });
  /** A Label that shows a star when a condition with `rules` is met. */
  const labelWith = (rules: unknown[], join?: string) => ({
    label: { en: `{${NAMED}, select, true {⭐} other {·}}` },
    conditions: {
      [NAMED_ID]: { about: 'node', ...(join && { join }), rules },
    },
  });

  it('is valid with an attribute rule, an edge rule and an edge count', () => {
    const { protocol, nodeType, textVariable, edgeType, setLabel } = fixture();
    setLabel(
      labelWith(
        [
          {
            type: 'node',
            id: testId('r1'),
            options: {
              type: nodeType,
              attribute: textVariable,
              operator: 'EXISTS',
            },
          },
          {
            type: 'edge',
            id: testId('r2'),
            options: { type: edgeType, operator: 'EXISTS' },
          },
          {
            type: 'edge',
            id: testId('r3'),
            options: { type: edgeType, count: 'MOST' },
          },
          {
            type: 'edge',
            id: testId('r4'),
            options: { count: 'GREATER_THAN_OR_EQUAL', value: 2 },
          },
        ],
        'AND',
      ),
    );
    expect(issuePathsOf(protocol)).toEqual([]);
  });

  it('refuses a rule about another node type, the participant, or an edge type that does not exist', () => {
    const { protocol, nodeType, egoVariable, setLabel } = fixture();
    setLabel(
      labelWith(
        [
          {
            type: 'node',
            id: testId('r1'),
            options: { type: 'someOtherType', operator: 'EXISTS' },
          },
          {
            type: 'ego',
            id: testId('r2'),
            options: { attribute: egoVariable, operator: 'EXISTS' },
          },
          {
            type: 'edge',
            id: testId('r3'),
            options: { type: 'gone', count: 'MOST' },
          },
        ],
        'OR',
      ),
    );
    const base = `codebook.node.${nodeType}.conditions.${NAMED_ID}.rules`;
    const paths = issuePathsOf(protocol);
    expect(paths).toContain(`${base}.0.options.type`);
    expect(paths).toContain(`${base}.1.type`);
    expect(paths).toContain(`${base}.2.options.type`);
  });

  it('refuses a label rule that names a layout', () => {
    const { protocol, nodeType, setLabel } = fixture();
    const [layoutId] = Object.keys(protocol.codebook.layouts ?? {});
    if (layoutId === undefined) throw new Error('The fixture has no layout');
    setLabel(
      labelWith([
        {
          type: 'node',
          id: testId('r1'),
          options: { type: nodeType, attribute: layoutId, operator: 'EXISTS' },
        },
      ]),
    );
    expect(issuePathsOf(protocol)).toEqual([
      `codebook.node.${nodeType}.conditions.${NAMED_ID}.rules.0.options.attribute`,
    ]);
  });

  it('lets a stage’s text ask about the participant, and refuses a condition about a node the stage does not have', () => {
    const { protocol, egoVariable } = fixture();
    const stages: Record<string, unknown>[] = protocol.stages;
    const index = stages.findIndex((stage) => stage.type === 'Information');
    const stage = stages[index];
    if (stage === undefined) throw new Error('No Information stage');
    stage.conditions = {
      [testId('answered')]: {
        rules: [
          {
            type: 'ego',
            id: testId('r1'),
            options: { attribute: egoVariable, operator: 'EXISTS' },
          },
        ],
      },
    };
    expect(issuePathsOf(protocol)).toEqual([]);

    stage.conditions = {
      [testId('linked')]: {
        about: 'node',
        rules: [{ type: 'edge', id: testId('r1'), options: { count: 'MOST' } }],
      },
    };
    expect(issuePathsOf(protocol)).toContain(
      `stages.${index}.conditions.${testId('linked')}.about`,
    );
  });
});
