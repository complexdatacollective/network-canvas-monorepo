import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import type { ProtocolValidationIssue } from '@codaco/protocol-validation';

import { describeProtocolProblems } from '../describeProtocolProblems.ts';

const PERSON = '3d5c30be-e733-490e-868d-fcc0dc3d5a4d';
const AGE = 'c7053a78-bcd5-44bb-bfca-36c8aefa793f';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';

const protocol = {
  localization: { defaultLocale: 'en', locales: ['en', 'es'] },
  codebook: {
    node: {
      [PERSON]: {
        name: 'Person',
        variables: { [AGE]: { name: 'age', options: [{}, {}] } },
      },
    },
  },
  stages: [
    { id: 'welcome', label: 'Welcome', mode: 'sideways' },
    { id: 'friends', label: '', prompts: [{}, { text: {} }] },
  ],
};

const intl = createAppIntl({ locale: 'en', messages: {} });
const languageName = (locale: string) =>
  locale === 'es' ? 'Spanish' : 'English';

const describeIssues = (...issues: ProtocolValidationIssue[]) =>
  describeProtocolProblems(
    protocol,
    issues,
    intl,
    languageName,
    'Architect',
  ).map(({ name, problems }) => ({
    name,
    problems: problems.map(({ steps, sentence }) =>
      [...steps, sentence].join(' | '),
    ),
  }));

describe('describeProtocolProblems', () => {
  it('groups the problems by stage, in the order of the interview, before the rest', () => {
    expect(
      describeIssues(
        {
          code: 'custom',
          path: ['codebook', 'node', PERSON, 'variables', AGE, 'options', 1],
          message: 'This option has no value.',
        },
        {
          code: 'custom',
          path: ['stages', 1, 'prompts', 1, 'text'],
          message: 'This wording cannot be blank.',
        },
        {
          code: 'invalid_value',
          path: ['stages', 0, 'mode'],
          message: 'Invalid option: expected one of "a"|"b"',
        },
        {
          code: 'too_small',
          path: ['stages', 1, 'label'],
          message: 'Too small: expected string to have >=1 characters',
        },
      ),
    ).toEqual([
      {
        name: 'Stage 1: Welcome',
        problems: ['The setting “mode” has a value that is not allowed.'],
      },
      {
        name: 'Stage 2',
        problems: [
          'Prompt 2 | This wording cannot be blank.',
          'Name | A required value is missing.',
        ],
      },
      {
        name: 'Node type “Person” in the codebook',
        problems: ['Attribute “age” | Option 2 | This option has no value.'],
      },
    ]);
  });

  it('lists a problem with the whole stage before those with its parts', () => {
    expect(
      describeIssues(
        {
          code: 'custom',
          path: ['stages', 0, 'skipLogic', 'filter', 'rules', 1, 'type'],
          message:
            'This rule is about a node type that is not in the codebook.',
        },
        {
          code: 'custom',
          path: ['stages', 0, 'subject'],
          message:
            'This stage is about a node type that is not in the codebook.',
        },
      )[0]?.problems,
    ).toEqual([
      'This stage is about a node type that is not in the codebook.',
      'Skip logic | Rule 2 | This rule is about a node type that is not in the codebook.',
    ]);
  });

  it('says a problem once when validation reports it several times', () => {
    const issue = {
      code: 'custom',
      path: ['stages', 0, 'subject'],
      message: 'This stage is about a node type that is not in the codebook.',
    };
    expect(describeIssues(issue, issue)[0]?.problems).toHaveLength(1);
  });

  it('replaces an id with the name that it belongs to, and never shows one', () => {
    const about = (id: string) =>
      describeIssues({
        code: 'custom',
        path: ['stages', 1, 'prompts', 0, 'highlight', 0, 'type'],
        message: `A highlight is about node type "${id}", which this stage does not show.`,
      })[0]?.problems;

    expect(about(PERSON)).toEqual([
      'Prompt 1 | Highlighting | A highlight is about node type "Person", which this stage does not show.',
    ]);
    expect(about(UNKNOWN)).toEqual([
      'Prompt 1 | Highlighting | This uses a node or edge type that is not in the codebook.',
    ]);
  });

  it('names the settings that do not exist', () => {
    expect(
      describeIssues({
        code: 'unrecognized_keys',
        path: ['stages', 0],
        message: 'Unrecognized keys: "colour", "size"',
        params: { keys: ['colour', 'size'] },
      })[0]?.problems,
    ).toEqual([
      'Architect does not recognize these settings: “colour” and “size”.',
    ]);
  });

  it('names the language of a problem in one language’s wording', () => {
    expect(
      describeIssues({
        code: 'custom',
        path: ['stages', 1, 'prompts', 1, 'text', 'es'],
        message: 'This wording cannot be blank.',
      })[0]?.problems,
    ).toEqual([
      'Prompt 2 | This wording cannot be blank. The problem is in the Spanish wording.',
    ]);
  });

  it('names the application that does not recognize a setting', () => {
    expect(
      describeProtocolProblems(
        protocol,
        [
          {
            code: 'unrecognized_keys',
            path: ['stages', 0],
            message: 'Unrecognized key',
            params: { keys: ['colour'] },
          },
        ],
        intl,
        languageName,
        'Fresco',
      )[0]?.problems[0]?.sentence,
    ).toBe('Fresco does not recognize this setting: “colour”.');
  });

  it.each([null, 'protocol', [], { stages: 'none', codebook: 4 }])(
    'describes the problems of a document of any shape: %j',
    (document) => {
      expect(
        describeProtocolProblems(
          document,
          [
            {
              code: 'invalid_type',
              path: ['stages', 3, 'prompts', 0],
              message: 'Invalid input: expected object, received undefined',
            },
          ],
          intl,
          languageName,
          'Architect',
        )[0]?.name,
      ).toBe('Stage 4');
    },
  );
});
