import type { IntlShape } from '@codaco/app-i18n/messages';
import {
  testId,
  testOptionId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type {
  Codebook,
  DynamicValueRole,
  Functions,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { namingFor } from '../fields/dynamicText/valueNaming.ts';
import type { RuleDraft } from '../rules/rule.ts';
import { functionRuleReadingOf } from '../rules/ruleCodebookSource.ts';
import type { ShortRuleReading } from '../rules/shortRuleSentence.ts';

const PERSON = testTypeId('person');
const KNOWS = testTypeId('knows');
const AGE = testVariableId('age');
const EMPLOYED = testVariableId('employed');
const HOBBIES = testVariableId('hobbies');
const NICKNAME = testVariableId('nickname');
const GENERATION = testId('dynamic/generation');
const CLOSENESS = testVariableId('closeness');
const OCCUPATION = testVariableId('occupation');
const HOUSEHOLD = testId('dynamic/household size');
const HOME = testVariableId('home');
const FRIENDS = testId('function/friends');

const option = (value: string, label: string) => ({
  id: testOptionId(HOBBIES, value),
  value,
  label: { en: label },
});

/** The protocol that the rules of `RULE_EXAMPLES` are about. */
const codebook: Readonly<Codebook> = {
  node: {
    [PERSON]: nodeTypeFixture({
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      variables: {
        [AGE]: { name: 'age', type: 'number' },
        // What a participant reads on the two answers, which no rule shows.
        [EMPLOYED]: {
          name: 'employed',
          type: 'boolean',
          options: [
            { label: { en: 'In work' }, value: true },
            { label: { en: 'Out of work' }, value: false, negative: true },
          ],
        },
        [NICKNAME]: { name: 'nickname', type: 'text' },
        [HOBBIES]: {
          name: 'hobbies',
          type: 'categorical',
          options: [
            option('music', 'Music'),
            option('sport', 'Team sports, such as football or netball'),
            option('reading', 'Reading'),
          ],
        },
      },
      dynamicAttributes: {
        [GENERATION]: {
          name: 'generation',
          type: 'number',
          value: { number: 1 },
        },
      },
    }),
  },
  edge: {
    [KNOWS]: {
      name: 'Knows',
      color: 'edge-color-seq-2',
      variables: { [CLOSENESS]: { name: 'closeness', type: 'scalar' } },
    },
  },
  ego: { variables: { [OCCUPATION]: { name: 'occupation', type: 'text' } } },
  interview: {
    dynamicAttributes: {
      [HOUSEHOLD]: {
        name: 'household size',
        type: 'number',
        value: { number: 3 },
      },
    },
  },
  layouts: { [HOME]: { name: 'Home' } },
};

const functions: Functions = {
  [FRIENDS]: { function: 'numberOfEdges', about: 'node', edgeType: KNOWS },
};

const rule = (type: string, options: Record<string, unknown>): RuleDraft => ({
  id: testId(`example/${JSON.stringify(options)}`),
  type,
  options,
});

const aboutPerson = (attribute: string, operator: string, value?: unknown) =>
  rule('node', {
    type: PERSON,
    attribute,
    operator,
    ...(value !== undefined && { value }),
  });

/** One rule of each kind, by what is particular to it. */
export const RULE_EXAMPLES = {
  'An attribute of a node': aboutPerson(AGE, 'GREATER_THAN_OR_EQUAL', 18),
  'A dynamic attribute': aboutPerson(GENERATION, 'EXACTLY', 2),
  'Several values': aboutPerson(HOBBIES, 'INCLUDES', ['music', 'sport']),
  'A Boolean value': aboutPerson(EMPLOYED, 'EXACTLY', true),
  'No value to compare with': aboutPerson(NICKNAME, 'EXISTS'),
  'Text': aboutPerson(NICKNAME, 'CONTAINS', 'Sam'),
  'An attribute that was deleted': aboutPerson(
    testVariableId('deleted'),
    'EXACTLY',
    3,
  ),
  'A layout': aboutPerson(HOME, 'EXISTS'),
  'Whether a node type is present': rule('node', {
    type: PERSON,
    operator: 'EXISTS',
  }),
  'An attribute of an edge': rule('edge', {
    type: KNOWS,
    attribute: CLOSENESS,
    operator: 'GREATER_THAN',
    value: 0.5,
  }),
  'Whether an edge type is present': rule('edge', {
    type: KNOWS,
    operator: 'NOT_EXISTS',
  }),
  'The ego': rule('ego', {
    attribute: OCCUPATION,
    operator: 'NOT',
    value: 'Student',
  }),
  'The interview': rule('interview', {
    attribute: HOUSEHOLD,
    operator: 'LESS_THAN',
    value: 6,
  }),
  'A contextual attribute of the interview': rule('contextual', {
    attribute: 'interviewLanguage',
    operator: 'EXACTLY',
    value: 'en',
  }),
  'The node type of a node': rule('contextual', {
    attribute: 'node_type',
    operator: 'EXACTLY',
    value: PERSON,
  }),
  'The node number of a node': rule('contextual', {
    attribute: 'node_number',
    operator: 'LESS_THAN',
    value: 6,
  }),
  'A function': rule('function', {
    function: FRIENDS,
    operator: 'GREATER_THAN',
    value: 2,
  }),
  'A function compared among nodes': rule('function', {
    function: FRIENDS,
    operator: 'MOST',
  }),
} as const satisfies Record<string, RuleDraft>;

/** What the rules of `RULE_EXAMPLES` are read with. */
export const exampleReading = (intl: IntlShape): ShortRuleReading => ({
  codebook,
  functions: functionRuleReadingOf({
    codebook,
    functions,
    languages: ['en'],
    naming: namingFor(intl, {
      codebook,
      context: {
        roles: new Set<DynamicValueRole>(['node']),
        entityTypeOf: () => PERSON,
        variablesFor: () => codebook.node?.[PERSON]?.variables,
        functions,
      },
    }),
  }),
});
