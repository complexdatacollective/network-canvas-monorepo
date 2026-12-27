import { interfaceTextAsShown } from '@codaco/interview/supplied-wording';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  type Condition,
  type CurrentProtocol,
  type Stage,
} from '@codaco/protocol-validation';
import {
  attributeName,
  dynamicAttributeName,
  functionName,
  interviewDynamicAttributeName,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';

import type { CodebookSubject } from '../protocol-context.ts';

/**
 * The protocol of the tests and stories of the dynamic attribute editor: each
 * owner has attributes of the types that a value or a rule can read, and the
 * interview has one dynamic attribute, “household size”.
 */

export const FRIEND = testTypeId('dynamic/friend');
export const RELATIVE = testTypeId('dynamic/relative');
export const KNOWS = testTypeId('dynamic/knows');

export const NAME = testVariableId('dynamic/name');
export const NICKNAME = testVariableId('dynamic/nickname');
export const SECRET = testVariableId('dynamic/secret');
export const AGE = testVariableId('dynamic/age');
export const CLOSENESS = testVariableId('dynamic/closeness');
export const BORN = testVariableId('dynamic/born');
export const MET = testVariableId('dynamic/met');
export const EGO_BORN = testVariableId('dynamic/ego born');
export const HOURS = testVariableId('dynamic/hours');
export const HOUSEHOLD = testId('dynamic/household size');

export const FRIEND_OWNER: CodebookSubject = { entity: 'node', type: FRIEND };
export const KNOWS_OWNER: CodebookSubject = { entity: 'edge', type: KNOWS };
export const EGO_OWNER: CodebookSubject = { entity: 'ego' };
export const INTERVIEW_OWNER: CodebookSubject = { entity: 'interview' };

export const attributeValue = (
  role: 'node' | 'edge' | 'ego',
  variableId: string,
) => ({
  value: attributeName(role, variableId),
});
export const dynamicValue = (role: 'node' | 'edge' | 'ego', id: string) => ({
  value: dynamicAttributeName(role, id),
});
export const interviewValue = (id: string) => ({
  value: interviewDynamicAttributeName(id),
});
export const functionValue = (id: string) => ({
  value: functionName(id),
});

type Rule = Condition['rules'][number];

const rule = (id: string, type: string, options: object): Rule =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the tests also write rules that the schema refuses
  ({ id: testId(`dynamic/rule/${id}`), type, options }) as Rule;

/** A rule about a Friend node. Its id is that of what it asks. */
export const friendRule = (
  attribute: string,
  operator: string,
  value?: unknown,
): Rule =>
  rule(`friend/${attribute}/${operator}/${String(value)}`, 'node', {
    type: FRIEND,
    attribute,
    operator,
    ...(value !== undefined && { value }),
  });

/** A rule about the hours that the ego works. Its id is that of what it asks. */
export const egoRule = (operator: string, value: number): Rule =>
  rule(`ego/${operator}/${value}`, 'ego', {
    attribute: HOURS,
    operator,
    value,
  });

/** A rule that asks whether a dynamic attribute of the interview is more than `value`. */
export const interviewRule = (attribute: string, value = 1): Rule =>
  rule(`interview/${attribute}/${value}`, 'interview', {
    attribute,
    operator: 'GREATER_THAN',
    value,
  });

/** What skips a stage while `skipRule` matches. */
export const skipLogic = (skipRule: Rule) => ({
  skipLogic: { action: 'SKIP', filter: { rules: [skipRule] } },
});

type NodeType = NonNullable<Codebook['node']>[string];

export type OwnerDefinitions = Pick<
  NodeType,
  'dynamicAttributes' | 'conditions' | 'functions'
>;

/** With `variables`, the attributes that the owner has instead of its own. */
type OwnerWithVariables = OwnerDefinitions & Pick<NodeType, 'variables'>;

export type OwnersDefinitions = Readonly<{
  friend?: OwnerDefinitions;
  knows?: OwnerWithVariables;
  ego?: OwnerWithVariables;
  interview?: OwnerDefinitions;
}>;

/** The codebook, with these definitions added to its owners. */
export const dynamicAttributeCodebook = ({
  friend,
  knows,
  ego,
  interview,
}: OwnersDefinitions = {}): Codebook => ({
  node: {
    [FRIEND]: nodeTypeFixture({
      name: 'Friend',
      variables: {
        [NAME]: { name: 'name', type: 'text', component: 'Text' },
        [NICKNAME]: { name: 'nickname', type: 'text', component: 'Text' },
        [SECRET]: {
          name: 'secret name',
          type: 'text',
          component: 'Text',
          encrypted: true,
        },
        [AGE]: { name: 'age', type: 'number', component: 'Number' },
        [CLOSENESS]: {
          name: 'closeness',
          type: 'number',
          component: 'Number',
        },
        [BORN]: { name: 'born', type: 'datetime', component: 'DatePicker' },
      },
      ...friend,
    }),
    [RELATIVE]: nodeTypeFixture({
      name: 'Relative',
      color: 'node-color-seq-2',
    }),
  },
  edge: {
    [KNOWS]: {
      name: 'Knows',
      color: 'edge-color-seq-1',
      variables: {
        [MET]: { name: 'first met', type: 'datetime', component: 'DatePicker' },
      },
      ...knows,
    },
  },
  ego: {
    variables: {
      [EGO_BORN]: {
        name: 'date of birth',
        type: 'datetime',
        component: 'DatePicker',
      },
      [HOURS]: {
        name: 'hours worked',
        type: 'number',
        component: 'Number',
      },
    },
    ...ego,
  },
  interview: {
    ...interview,
    dynamicAttributes: {
      [HOUSEHOLD]: {
        name: 'household size',
        type: 'number',
        value: functionValue(testId('dynamic/count relatives')),
      },
      ...interview?.dynamicAttributes,
    },
    functions: {
      [testId('dynamic/count relatives')]: {
        function: 'numberOfNodes',
        nodeType: RELATIVE,
      },
      ...interview?.functions,
    },
  },
});

/** A stage of text, which `rest` is added to. */
export const informationStage = (
  label: string,
  { content, ...rest }: Readonly<Record<string, unknown>> = {},
): Stage =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a stage of the least that the schema takes, which the tests parse
  ({
    id: testId(`dynamic/stage/${label}`),
    type: 'Information',
    label,
    content: content ?? { en: 'Hello.' },
    ...rest,
  }) as Stage;

const FINISH: Stage = {
  id: testId('dynamic/stage/finish'),
  type: 'FinishSession',
  label: 'Finish',
  mode: 'automatic',
  outcome: 'completed',
  finishedContent: { en: 'Finished.' },
} as const;

/** A whole protocol, for `CurrentProtocolSchema` or a host. */
export const dynamicAttributeProtocol = (
  codebook: Codebook,
  stages: readonly Stage[] = [informationStage('Welcome')],
): CurrentProtocol => {
  const protocol = {
    name: 'Dynamic attributes',
    schemaVersion: 9 as const,
    localization: { defaultLocale: 'en', locales: ['en'] },
    codebook,
    stages: [...stages, FINISH],
  };
  return { ...protocol, interfaceText: interfaceTextAsShown(protocol) };
};
