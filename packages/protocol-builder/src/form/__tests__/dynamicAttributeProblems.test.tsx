import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  defaultNodeLabel,
  dynamicValueNameFor,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import {
  dynamicAttributeName,
  functionName,
  interviewDynamicAttributeName,
} from '@codaco/protocol-validation/testing';

import {
  codebookDefinitionProblems,
  namedCodebookDefinitionProblem,
} from '../../localization/dynamicAttributeProblems.ts';
import type { CodebookSubject } from '../../protocol-context.ts';
import { readMessage } from '../../testing/i18n.ts';

const NICKNAME = testId('dynamic attribute/nickname');
const GREETING = testId('dynamic attribute/greeting');
const CONDITION = testId('condition');
const FUNCTION = testId('function');
const GONE = testId('gone');
const PERSON = { entity: 'node', type: testTypeId('person') } as const;

const label = dynamicValueNameFor({ kind: 'label', role: 'node' });

const problemsOf = (
  definition: Readonly<Record<string, unknown>>,
  subject: CodebookSubject = PERSON,
) =>
  codebookDefinitionProblems(subject, definition, undefined).map(
    ({ definition: id, message }) => [id, readMessage(message)],
  );

const text = (value: string) => ({
  name: 'Nickname',
  type: 'text',
  value: { value },
});

describe('codebookDefinitionProblems', () => {
  it('finds nothing wrong with the starting label', () => {
    expect(problemsOf(defaultNodeLabel(englishNodeLabelWording()))).toEqual([]);
  });

  it('finds a label with no wording in any language', () => {
    expect(problemsOf({ label: { en: ' ', fr: '' } })).toEqual([
      ['label', 'Enter the label.'],
    ]);
    expect(problemsOf({ label: { en: ' ', fr: 'Salut' } })).toEqual([]);
  });

  it('finds a label that shows itself', () => {
    expect(problemsOf({ label: { fr: `{${label}}` } })).toEqual([
      ['label', 'The label cannot show itself.'],
    ]);
  });

  it('finds a label that has an “If” with no rules', () => {
    const name = dynamicValueNameFor({
      kind: 'condition',
      conditionId: CONDITION,
    });
    const definition = {
      label: { en: 'Hi', fr: `{${name}, select, true {A} other {B}}` },
    };
    const rules = [
      {
        type: 'node',
        id: testId('rule/exists'),
        options: { type: PERSON.type, operator: 'EXISTS' },
      },
    ];
    expect(
      problemsOf({
        ...definition,
        conditions: { [CONDITION]: { about: 'node', rules: [] } },
      }),
    ).toEqual([
      [
        'label',
        'Each “If” in the conditional text needs at least one rule. Select the conditional text to open its settings, then add a rule or delete the conditional text.',
      ],
    ]);
    expect(
      problemsOf({
        ...definition,
        conditions: { [CONDITION]: { about: 'node', rules } },
      }),
    ).toEqual([]);
  });

  it('finds the dynamic attributes that read each other', () => {
    const cycle =
      'It cannot use itself, either directly or through another dynamic attribute.';
    expect(
      problemsOf({
        dynamicAttributes: {
          [NICKNAME]: text(dynamicAttributeName('node', GREETING)),
          [GREETING]: text(dynamicAttributeName('node', NICKNAME)),
        },
      }),
    ).toEqual([
      [NICKNAME, cycle],
      [GREETING, cycle],
    ]);
  });

  it.each<[string, Readonly<Record<string, unknown>>, string]>([
    [
      'a value that no longer exists',
      {
        dynamicAttributes: {
          [NICKNAME]: text(dynamicAttributeName('node', GONE)),
        },
      },
      'It uses an attribute or a function that no longer exists.',
    ],
    [
      'a value of another type',
      {
        dynamicAttributes: {
          [NICKNAME]: {
            name: 'Nickname',
            type: 'text',
            value: {
              value: functionName(FUNCTION),
            },
          },
        },
        functions: { [FUNCTION]: { function: 'numberOfEdges', about: 'node' } },
      },
      'It uses a value of the wrong type.',
    ],
    [
      'the label',
      { dynamicAttributes: { [NICKNAME]: text(label) } },
      'It uses a label, which a dynamic attribute cannot use.',
    ],
    [
      'a condition that no longer exists',
      {
        dynamicAttributes: {
          [NICKNAME]: {
            name: 'Nickname',
            type: 'boolean',
            conditionId: CONDITION,
          },
        },
      },
      'It uses rules that no longer exist.',
    ],
  ])('finds a dynamic attribute that uses %s', (_what, definition, message) => {
    expect(problemsOf(definition)).toContainEqual([NICKNAME, message]);
  });

  it('finds the problems of the interview’s dynamic attributes', () => {
    expect(
      problemsOf(
        {
          dynamicAttributes: {
            [NICKNAME]: text(interviewDynamicAttributeName(GONE)),
          },
        },
        { entity: 'interview' },
      ),
    ).toEqual([
      [NICKNAME, 'It uses an attribute or a function that no longer exists.'],
    ]);
  });
});

describe('namedCodebookDefinitionProblem', () => {
  const ownerDefinition = {
    label: {},
    dynamicAttributes: { [NICKNAME]: text(dynamicAttributeName('node', GONE)) },
  };
  const [labelProblem, attributeProblem] = codebookDefinitionProblems(
    PERSON,
    ownerDefinition,
    undefined,
  );

  it.each<[CodebookSubject, string]>([
    [PERSON, 'of Person nodes'],
    [{ entity: 'edge', type: PERSON.type }, 'of Person edges'],
    [{ entity: 'ego' }, 'of the ego'],
    [{ entity: 'interview' }, 'of the interview'],
  ])('names a dynamic attribute of %o by its name and owner', (subject, of) => {
    if (attributeProblem === undefined) throw new Error('expected a problem');
    expect(
      readMessage(
        namedCodebookDefinitionProblem({
          subject,
          typeName: 'Person',
          ownerDefinition,
          problem: attributeProblem,
        }),
      ),
    ).toBe(
      `Dynamic attribute “Nickname” ${of}: It uses an attribute or a function that no longer exists.`,
    );
  });

  it('names a label’s problem by its node type', () => {
    if (labelProblem === undefined) throw new Error('expected a problem');
    expect(
      readMessage(
        namedCodebookDefinitionProblem({
          subject: PERSON,
          typeName: 'Person',
          ownerDefinition,
          problem: labelProblem,
        }),
      ),
    ).toBe('Label of Person nodes: Enter the label.');
  });
});
