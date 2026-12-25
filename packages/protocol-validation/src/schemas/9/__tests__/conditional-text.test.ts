import { describe, expect, it } from 'vitest';

import { withFinishStage } from '../../../__tests__/finishStage.ts';
import {
  testId,
  testVariableId,
  withTestCodebookIds,
} from '../../../__tests__/testIds.ts';
import { CONTENT_DOCUMENT_PROBLEMS } from '../../../localization/contentDocumentProblems.ts';
import { formOf } from '../../../testing/fixtures.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { dynamicValueNameFor, optionCaseKey } from '../dynamic-value-names.ts';
import { ProtocolSchemaV9 } from '../schema.ts';

const KNOWN_ID = testId('known');
const NAMED_ID = testId('named');
const KNOWN = dynamicValueNameFor({ kind: 'condition', conditionId: KNOWN_ID });
const NAMED = dynamicValueNameFor({ kind: 'condition', conditionId: NAMED_ID });
const NAME = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('name'),
});
const CATEGORY = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: testVariableId('category'),
});
const EGO_AGE = dynamicValueNameFor({
  kind: 'attribute',
  role: 'ego',
  variableId: testVariableId('egoAge'),
});
// The id that the fixture gives the "friend" option of the person's category.
const FRIEND = optionCaseKey(
  testId(`option/${testVariableId('category')}/friend`),
);
const FIELD = testId('field-name');
const PROMPT = 'stages.0.form.fields.0.prompt.en';

const egoRule = {
  type: 'ego',
  id: testId('rule'),
  options: { attribute: 'egoName', operator: 'EXISTS' },
};
const conditions = {
  [KNOWN_ID]: { rules: [egoRule] },
  [NAMED_ID]: { rules: [{ ...egoRule, id: testId('rule-2') }] },
};

/**
 * The base protocol, whose Name Generator's form asks `prompt` (one line of
 * markdown, about the person being added) and whose prompt is
 * `stagePrompt` (one line of markdown, about no node).
 */
const protocolAsking = (prompt: string, stagePrompt = 'Who do you know?') => {
  const base = createBaseProtocol();
  const [nameGenerator, ...rest] = base.stages;
  return withFinishStage(
    withTestCodebookIds({
      ...base,
      stages: [
        {
          ...nameGenerator,
          conditions,
          form: {
            title: localized('Add person'),
            ...formOf([
              { id: FIELD, variable: 'name', prompt: localized(prompt) },
            ]),
          },
          prompts: [{ id: testId('prompt1'), text: localized(stagePrompt) }],
        },
        ...rest,
      ],
    }),
  );
};

const problemsOf = (protocol: unknown) => {
  const result = ProtocolSchemaV9.safeParse(protocol);
  return result.success
    ? []
    : result.error.issues.map(({ path, message }) => ({
        path: path.join('.'),
        message,
      }));
};

describe('conditional text in one line of text', () => {
  it.each([
    ['a condition', `{${KNOWN}, select, true {Their name?} other {Name?}}`],
    [
      'a condition that is not met',
      `{${KNOWN}, select, false {Name?} other {Their name?}}`,
    ],
    [
      'else if, through a further condition in the other version',
      `{${KNOWN}, select, true {Their name?} other {{${NAMED}, select, true {Name again?} other {Name?}}}}`,
    ],
    [
      'each answer of an attribute, inside a sentence',
      `What is the name of {${CATEGORY}, select, missing {this person} ${FRIEND} {your **friend**} other {your relative}}?`,
    ],
    [
      'a number, by whether it is singular or plural',
      `Name of {${EGO_AGE}, select, missing {the person} other {{${EGO_AGE}, plural, one {your # year old} other {your # years old}}}}?`,
    ],
    [
      'conditional text that shows a value',
      `{${KNOWN}, select, true {Is {${NAME}} right?} other {Name?}}`,
    ],
  ])('accepts %s', (_, prompt) => {
    expect(problemsOf(protocolAsking(prompt))).toEqual([]);
  });

  it('accepts conditional text in a prompt about no node', () => {
    expect(
      problemsOf(
        protocolAsking(
          'Name?',
          `Who {${KNOWN}, select, true {else} other {}} do you know?`,
        ),
      ),
    ).toEqual([]);
  });

  it.each([
    [
      'a line break in a version',
      `{${KNOWN}, select, true {Their\nname?} other {Name?}}`,
    ],
    [
      'a condition without a version for true or false',
      `{${KNOWN}, select, yes {Their name?} other {Name?}}`,
    ],
    [
      'an attribute without a version for no answer',
      `{${CATEGORY}, select, ${FRIEND} {Friend?} other {Name?}}`,
    ],
    ['a plural that is not inside a select', `{${EGO_AGE}, plural, other {#}}`],
  ])('refuses %s', (_, prompt) => {
    // One line of text cannot contain a line break either.
    expect(problemsOf(protocolAsking(prompt))).toContainEqual({
      path: PROMPT,
      message: CONTENT_DOCUMENT_PROBLEMS.inlineChoice,
    });
  });

  it('refuses conditional text whose condition the stage does not have', () => {
    const gone = dynamicValueNameFor({
      kind: 'condition',
      conditionId: testId('gone'),
    });
    expect(
      problemsOf(protocolAsking(`{${gone}, select, true {A?} other {B?}}`)),
    ).toEqual([
      { path: PROMPT, message: expect.stringContaining('no longer exist') },
    ]);
  });

  it('refuses conditional text for an answer that the attribute does not have', () => {
    const gone = optionCaseKey(testId('gone'));
    expect(
      problemsOf(
        protocolAsking(
          `{${CATEGORY}, select, missing {A?} ${gone} {B?} other {C?}}`,
        ),
      ),
    ).toEqual([
      {
        path: PROMPT,
        message: expect.stringContaining('an option that no longer exists'),
      },
    ]);
  });

  it('refuses conditional text about a node that the text does not refer to', () => {
    expect(
      problemsOf(
        protocolAsking(
          'Name?',
          `Who do you know{${CATEGORY}, select, missing {} other {, friend}}?`,
        ),
      ),
    ).toEqual([
      {
        path: 'stages.0.prompts.0.text.en',
        message: expect.stringContaining('does not refer to that node'),
      },
    ]);
  });
});
