import { describe, expect, it } from 'vitest';

import {
  parseIssues,
  unionBranchIssues,
} from '../../../__tests__/schemaIssues.ts';
import { validationRuleMessages } from '../../../messages.ts';
import { collectLocalizedStrings } from '../../../utils/collectLocalizedStrings.ts';
import { createBaseProtocol, localized } from '../../../utils/test-utils.ts';
import { validations } from '../variables/validation.ts';
import {
  VARIABLE_TYPE_VALIDATIONS,
  VariableSchema,
} from '../variables/variable.ts';

/**
 * The rules that the interview enforces on a text or number answer, and that
 * schema 9 therefore accepts: an email address, a text pattern, and decimal
 * bounds on a number.
 */

const ZIP_CODE = {
  regex: '^[0-9]{5}$',
  hint: localized('A five-digit ZIP code.'),
  errorMessage: localized('Enter a five-digit ZIP code.'),
};

const textVariable = (validation: Record<string, unknown>) => ({
  name: 'zip',
  type: 'text',
  component: 'Text',
  validation,
});

const numberVariable = (validation: Record<string, unknown>) => ({
  name: 'height',
  type: 'number',
  component: 'Number',
  validation,
});

const issuesOf = (variable: unknown) =>
  parseIssues(VariableSchema.safeParse(variable));

/**
 * A value of the right type for no variable schema is refused by the union as
 * a whole; the branch of its own type says why.
 */
const branchIssuesOf = (variable: unknown) =>
  unionBranchIssues(VariableSchema.safeParse(variable));

describe('the email rule', () => {
  it('is accepted on a text attribute', () => {
    expect(issuesOf(textVariable({ email: true }))).toEqual([]);
  });

  it('is refused on a number attribute', () => {
    expect(issuesOf(numberVariable({ email: true }))).toEqual([
      { path: 'validation', code: 'unrecognized_keys', keys: ['email'] },
    ]);
  });

  it('takes a boolean, not a string', () => {
    expect(branchIssuesOf(textVariable({ email: 'yes' }))).toContainEqual([
      { path: 'validation.email', code: 'invalid_type' },
    ]);
  });
});

describe('the pattern rule', () => {
  it('is accepted on a text attribute with its regular expression and both sentences', () => {
    expect(issuesOf(textVariable({ pattern: ZIP_CODE }))).toEqual([]);
  });

  it('refuses a regular expression that does not compile, and says so', () => {
    expect(
      issuesOf(textVariable({ pattern: { ...ZIP_CODE, regex: '([0-9' } })),
    ).toEqual([
      {
        path: 'validation.pattern.regex',
        code: 'custom',
        message: 'The text pattern is not a valid regular expression.',
      },
    ]);
  });

  it('refuses an empty regular expression', () => {
    expect(
      issuesOf(textVariable({ pattern: { ...ZIP_CODE, regex: '' } })),
    ).toEqual([{ path: 'validation.pattern.regex', code: 'too_small' }]);
  });

  it.each(['hint', 'errorMessage'] as const)(
    'refuses a pattern without its %s',
    (sentence) => {
      const { [sentence]: _left, ...pattern } = ZIP_CODE;
      expect(branchIssuesOf(textVariable({ pattern }))).toContainEqual([
        { path: `validation.pattern.${sentence}`, code: 'invalid_type' },
      ]);
    },
  );

  it('refuses a blank sentence', () => {
    expect(
      issuesOf(
        textVariable({ pattern: { ...ZIP_CODE, hint: localized('   ') } }),
      ),
    ).toEqual([
      {
        path: 'validation.pattern.hint.en',
        code: 'custom',
        message: 'This wording cannot be blank.',
      },
    ]);
  });

  it('is refused on a number attribute', () => {
    expect(issuesOf(numberVariable({ pattern: ZIP_CODE }))).toEqual([
      { path: 'validation', code: 'unrecognized_keys', keys: ['pattern'] },
    ]);
  });

  it('puts both sentences in the translation table', () => {
    const protocol = createBaseProtocol();
    const withPattern = {
      ...protocol,
      codebook: {
        ...protocol.codebook,
        ego: {
          variables: {
            ...protocol.codebook.ego.variables,
            egoName: {
              ...protocol.codebook.ego.variables.egoName,
              validation: { pattern: ZIP_CODE },
            },
          },
        },
      },
    };
    const paths = collectLocalizedStrings(withPattern).map(({ path }) =>
      path.join('.'),
    );
    expect(paths).toEqual(
      expect.arrayContaining([
        'codebook.ego.variables.egoName.validation.pattern.hint',
        'codebook.ego.variables.egoName.validation.pattern.errorMessage',
      ]),
    );
  });
});

describe('the bounds of a number', () => {
  it('accept decimals', () => {
    expect(issuesOf(numberVariable({ minValue: 0.5, maxValue: 2.75 }))).toEqual(
      [],
    );
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, '2'])(
    'refuse %s, which is not a finite number',
    (bound) => {
      expect(
        branchIssuesOf(numberVariable({ minValue: bound })),
      ).toContainEqual([{ path: 'validation.minValue', code: 'invalid_type' }]);
    },
  );

  it('leave text lengths whole numbers', () => {
    expect(branchIssuesOf(textVariable({ minLength: 1.5 }))).toContainEqual([
      { path: 'validation.minLength', code: 'invalid_type' },
    ]);
  });
});

describe('the rules of schema 9', () => {
  it('no longer include requiredAcceptsNull', () => {
    expect(Object.keys(validations)).not.toContain('requiredAcceptsNull');
    expect(issuesOf(textVariable({ requiredAcceptsNull: true }))).toEqual([
      {
        path: 'validation',
        code: 'unrecognized_keys',
        keys: ['requiredAcceptsNull'],
      },
    ]);
  });

  it('give email and pattern to text attributes only', () => {
    const typesWith = (rule: string) =>
      Object.entries(VARIABLE_TYPE_VALIDATIONS)
        .filter(([, rules]) => Object.hasOwn(rules, rule))
        .map(([type]) => type);
    expect(typesWith('email')).toEqual(['text']);
    expect(typesWith('pattern')).toEqual(['text']);
  });

  it('each have a name for researchers', () => {
    const unnamed = Object.keys(validations).filter(
      (rule) => !Object.hasOwn(validationRuleMessages, rule),
    );
    expect(unnamed).toEqual([]);
  });
});
