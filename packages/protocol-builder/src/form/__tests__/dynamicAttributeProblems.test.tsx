import { describe, expect, it } from 'vitest';

import {
  dynamicValueNameFor,
  LABEL_DEFINITION_KEY,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';

import {
  codebookDefinitionProblems,
  namedCodebookDefinitionProblem,
} from '../../localization/dynamicAttributeProblems.ts';
import { readMessage } from '../../testing/i18n.ts';
import { testId } from '../../testing/testId.ts';

const NICKNAME = testId('dynamic attribute/nickname');
const GREETING = testId('dynamic attribute/greeting');
const nickname = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: NICKNAME,
});
const greeting = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: GREETING,
});
const label = dynamicValueNameFor({ kind: 'label', role: 'node' });
const PERSON = { entity: 'node', type: 'person' } as const;

describe('codebookDefinitionProblems', () => {
  it('finds a dynamic attribute that shows itself, directly or through another, by its id and language', () => {
    const problems = codebookDefinitionProblems(PERSON, {
      ...defaultNodeLabel(englishNodeLabelWording()),
      dynamicAttributes: {
        [NICKNAME]: { name: 'Nickname', text: { en: `{${greeting}}` } },
        [GREETING]: { name: 'Greeting', text: { en: `Hi {${nickname}}` } },
      },
    });

    expect(problems.map(({ key, locale }) => [key, locale])).toEqual([
      [NICKNAME, 'en'],
      [GREETING, 'en'],
    ]);
    expect(readMessage(problems[0]?.message ?? '')).toBe(
      'A dynamic attribute cannot show itself, either directly or through another dynamic attribute.',
    );
  });

  it('finds a Label that shows itself, and nothing wrong with the starting Label', () => {
    expect(
      codebookDefinitionProblems(PERSON, { label: { fr: `{${label}}` } }),
    ).toEqual([
      expect.objectContaining({ key: LABEL_DEFINITION_KEY, locale: 'fr' }),
    ]);
    expect(
      codebookDefinitionProblems(
        PERSON,
        defaultNodeLabel(englishNodeLabelWording()),
      ),
    ).toEqual([]);
  });

  it('finds a dynamic attribute and a Label of its own that have no wording in any language, under no language', () => {
    const problems = codebookDefinitionProblems(PERSON, {
      label: {},
      dynamicAttributes: {
        [NICKNAME]: { name: 'Nickname', text: { en: ' ' } },
        [GREETING]: { name: 'Greeting', text: { fr: 'Salut' } },
      },
    });

    expect(
      problems.map(({ key, locale, message }) => [
        key,
        locale,
        readMessage(message),
      ]),
    ).toEqual([
      [NICKNAME, undefined, 'Enter a value.'],
      [LABEL_DEFINITION_KEY, undefined, 'Enter the label.'],
    ]);
  });

  it('finds a Label and a dynamic attribute whose text has an “If” with no rules, under no language', () => {
    const RULELESS = testId('condition/ruleless');
    const COMPLETE = testId('condition/complete');
    const ifOf = (conditionId: string) =>
      `{${dynamicValueNameFor({ kind: 'condition', conditionId })}, select, true {A} other {B}}`;
    const problems = codebookDefinitionProblems(PERSON, {
      label: { en: 'Hi', fr: ifOf(RULELESS) },
      dynamicAttributes: {
        [NICKNAME]: { name: 'Nickname', text: { en: ifOf(RULELESS) } },
        [GREETING]: { name: 'Greeting', text: { en: ifOf(COMPLETE) } },
      },
      conditions: {
        [RULELESS]: { about: 'node', rules: [] },
        [COMPLETE]: {
          about: 'node',
          rules: [
            {
              type: 'node',
              id: testId('rule/exists'),
              options: { type: 'person', operator: 'EXISTS' },
            },
          ],
        },
      },
    });

    expect(
      problems.map(({ key, locale, message }) => [
        key,
        locale,
        readMessage(message),
      ]),
    ).toEqual([
      [
        NICKNAME,
        undefined,
        'Each “If” needs at least one rule. Select the logic to open its settings, then add a rule or delete the logic.',
      ],
      [
        LABEL_DEFINITION_KEY,
        undefined,
        'Each “If” needs at least one rule. Select the logic to open its settings, then add a rule or delete the logic.',
      ],
    ]);
  });

  // Whether a node is the participant is refused by the editor of the
  // Label's or the dynamic attribute's own text, which says why. It is not a
  // dynamic attribute that shows itself.
  it('does not say that a Label or a dynamic attribute that asks whether the node is the participant shows itself', () => {
    const ASKS = testId('condition/asks-participant');
    const ifAsks = `{${dynamicValueNameFor({ kind: 'condition', conditionId: ASKS })}, select, true {You} other {Them}}`;
    expect(
      codebookDefinitionProblems(PERSON, {
        label: { en: ifAsks },
        dynamicAttributes: {
          [NICKNAME]: { name: 'Nickname', text: { en: ifAsks } },
          [GREETING]: { name: 'Greeting', text: { en: `Hi {${nickname}}` } },
        },
        conditions: {
          [ASKS]: {
            about: 'node',
            rules: [
              {
                type: 'participant',
                id: testId('rule/participant'),
                options: { is: true },
              },
            ],
          },
        },
      }),
    ).toEqual([]);
  });

  it('finds the problems of the participant’s dynamic attributes', () => {
    const own = dynamicValueNameFor({
      kind: 'dynamicAttribute',
      role: 'ego',
      id: NICKNAME,
    });
    expect(
      codebookDefinitionProblems(
        { entity: 'ego' },
        {
          dynamicAttributes: {
            [NICKNAME]: { name: 'Nickname', text: { en: `{${own}}` } },
          },
        },
      ),
    ).toEqual([expect.objectContaining({ key: NICKNAME, locale: 'en' })]);
  });
});

describe('namedCodebookDefinitionProblem', () => {
  const entityDefinition = {
    dynamicAttributes: {
      [NICKNAME]: { name: 'Nickname', text: { en: `{${nickname}}` } },
    },
  };
  const [problem] = codebookDefinitionProblems(PERSON, entityDefinition);

  it('names a dynamic attribute’s problem by its name under its entity type', () => {
    if (problem === undefined) throw new Error('expected a problem');
    expect(
      readMessage(
        namedCodebookDefinitionProblem({
          subject: PERSON,
          typeName: 'Person',
          entityDefinition,
          problem,
        }),
      ),
    ).toBe(
      'Dynamic attribute “Nickname” of Person nodes: A dynamic attribute cannot show itself, either directly or through another dynamic attribute.',
    );
    expect(
      readMessage(
        namedCodebookDefinitionProblem({
          subject: { entity: 'ego' },
          typeName: '',
          entityDefinition,
          problem,
        }),
      ),
    ).toBe(
      'Dynamic attribute “Nickname” of the participant: A dynamic attribute cannot show itself, either directly or through another dynamic attribute.',
    );
  });

  it('names a Label’s problem by its node type', () => {
    expect(
      readMessage(
        namedCodebookDefinitionProblem({
          subject: PERSON,
          typeName: 'Person',
          entityDefinition: {},
          problem: {
            key: LABEL_DEFINITION_KEY,
            locale: 'en',
            message: problem?.message ?? '',
          },
        }),
      ),
    ).toBe(
      'Label of Person nodes: A dynamic attribute cannot show itself, either directly or through another dynamic attribute.',
    );
  });
});
