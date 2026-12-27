import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ecosystemLocales } from '@codaco/app-i18n/locales';
import { createAppIntl, withoutIsolates } from '@codaco/app-i18n/messages';
import { AppI18nProvider } from '@codaco/app-i18n/react';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { Codebook } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { describeRule } from '../ruleDescription.ts';
import RulePreview from '../RulePreview.tsx';

const PERSON = testTypeId('person');
const CHOICES = testVariableId('choices');
const RATING = testVariableId('rating');

const option = (variable: string, value: string, label: string) => ({
  id: testId(`option/${variable}/${value}`),
  label: { en: label },
  value,
});

// Labels whose first sound changes the Spanish list word ("e" before an i
// sound, "u" before an o sound), one of them hidden behind Markdown, and one
// in a right-to-left script.
const labels = [
  ['ana', 'Ana'],
  ['isabel', '**Isabel**'],
  ['olga', 'Olga'],
  ['joyful', 'سعيد'],
] as const;

const codebook: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({
      name: 'Person',
      color: 'node-color-seq-2',
      shape: { default: 'square' },
      variables: {
        [CHOICES]: {
          name: 'Choices',
          type: 'categorical',
          options: labels.map(([value, label]) =>
            option('Choices', value, label),
          ),
        },
        [RATING]: {
          name: 'Rating',
          type: 'ordinal',
          options: labels.map(([value, label]) =>
            option('Rating', value, label),
          ),
        },
      },
    }),
  },
};

const cases = [
  ['INCLUDES', CHOICES],
  ['INCLUDES', RATING],
  ['EXCLUDES', CHOICES],
  ['EXCLUDES', RATING],
  ['EXACTLY', CHOICES],
] as const;

const operandLists = [
  ['ana', 'isabel'],
  ['ana', 'olga'],
  ['joyful', 'isabel', 'olga'],
] as const;

afterEach(cleanup);

/**
 * A rule's operands are read in two places: in the sentence that the
 * builder's labels, logic summaries and version names show
 * (`description.text`), and in the preview that the rule list and the
 * printable summary draw. Both have to join the operands with the same list
 * word, chosen from the same readings of them, in every language, or a rule
 * says "Low or High" in its row and "Low and High" in its summary.
 */
describe('a rule’s operands, read in its sentence and drawn in its preview', () => {
  for (const locale of ['en', 'es', 'ar', 'zh-Hans']) {
    for (const [operator, attribute] of cases) {
      for (const value of operandLists) {
        it(`reads ${operator} ${attribute} ${value.join(' ')} the same way in ${locale}`, () => {
          const description = describeRule({
            rule: {
              id: 'rule-1',
              type: 'node',
              options: { type: PERSON, attribute, operator, value },
            },
            codebook,
            intl: createAppIntl({ locale }),
          });
          const { container } = render(
            <AppI18nProvider
              locale={locale}
              locales={ecosystemLocales}
              manageDocument={false}
            >
              <RulePreview description={description} codebook={codebook} />
            </AppI18nProvider>,
          );
          const operand = container.querySelector('[data-rule-part="operand"]');
          const drawn = operand?.textContent ?? '';

          expect(drawn).not.toBe('');
          expect(withoutIsolates(description.text).endsWith(` ${drawn}`)).toBe(
            true,
          );
        });
      }
    }
  }
});

it('draws each operand isolated from the words around it, as the sentence isolates it', () => {
  const description = describeRule({
    rule: {
      id: 'rule-1',
      type: 'node',
      options: {
        type: PERSON,
        attribute: RATING,
        operator: 'INCLUDES',
        value: ['joyful', 'isabel'],
      },
    },
    codebook,
  });
  const { container } = render(
    <RulePreview description={description} codebook={codebook} />,
  );
  const tokens = Array.from(
    container.querySelectorAll('[data-rule-part="value"]'),
  );

  expect(tokens.map((token) => token.tagName)).toEqual(['BDI', 'BDI']);
  expect(tokens.map((token) => token.textContent)).toEqual(['سعيد', 'Isabel']);
  expect(
    container.querySelector('[data-rule-part="operand"]')?.textContent,
  ).toBe('سعيد or Isabel');
});

/**
 * A value with no direction of its own, such as "3+" or a stored "1.", is
 * isolated in the direction of the sentence around it, so in a right-to-left
 * sentence it reads right to left. A `<bdi>` without a `dir` would show it
 * left to right, and the preview would read differently from the sentence.
 */
it('draws each operand in the direction that the sentence isolates it in', () => {
  const mixedCodebook: Codebook = {
    node: {
      [PERSON]: nodeTypeFixture({
        name: 'Person',
        color: 'node-color-seq-2',
        shape: { default: 'square' },
        variables: {
          [CHOICES]: {
            name: 'Choices',
            type: 'categorical',
            options: [
              option('Choices', 'joyful', 'سعيد'),
              option('Choices', 'isabel', '**Isabel**'),
              option('Choices', '1.', ''),
            ],
          },
        },
      }),
    },
  };
  const tokensIn = (locale: string) => {
    const description = describeRule({
      rule: {
        id: 'rule-1',
        type: 'node',
        options: {
          type: PERSON,
          attribute: CHOICES,
          operator: 'INCLUDES',
          value: ['joyful', 'isabel', '3+', '1.'],
        },
      },
      codebook: mixedCodebook,
      intl: createAppIntl({ locale }),
    });
    const { container, unmount } = render(
      <AppI18nProvider
        locale={locale}
        locales={ecosystemLocales}
        manageDocument={false}
      >
        <RulePreview description={description} codebook={mixedCodebook} />
      </AppI18nProvider>,
    );
    const tokens = Array.from(
      container.querySelectorAll('[data-rule-part="value"]'),
      (token) => [token.textContent, token.getAttribute('dir')],
    );
    unmount();
    return tokens;
  };

  expect(tokensIn('ar')).toEqual([
    ['سعيد', 'auto'],
    ['Isabel', 'auto'],
    ['3+', 'rtl'],
    ['1.', 'rtl'],
  ]);
  expect(tokensIn('en')).toEqual([
    ['سعيد', 'auto'],
    ['Isabel', 'ltr'],
    ['3+', 'ltr'],
    ['1.', 'ltr'],
  ]);
});

/**
 * Only an option's label is Markdown. The value of an option that the
 * attribute no longer has, and the value that names an option with no label,
 * are stored values, and Markdown would remove the characters that they
 * consist of: `_other_` would read as "other", and `1.` as nothing at all.
 */
describe('an operand that is not an option label', () => {
  const unlabelledCodebook: Codebook = {
    node: {
      [PERSON]: nodeTypeFixture({
        name: 'Person',
        color: 'node-color-seq-2',
        shape: { default: 'square' },
        variables: {
          [CHOICES]: {
            name: 'Choices',
            type: 'categorical',
            options: [
              option('Choices', 'isabel', '**Isabel**'),
              option('Choices', '1.', ''),
            ],
          },
        },
      }),
    },
  };

  const describeOperands = (value: string[]) =>
    describeRule({
      rule: {
        id: 'rule-1',
        type: 'node',
        options: {
          type: PERSON,
          attribute: CHOICES,
          operator: 'INCLUDES',
          value,
        },
      },
      codebook: unlabelledCodebook,
    });

  it('reads the value of a removed option and of an unlabelled option as stored, in the sentence', () => {
    const description = describeOperands(['isabel', '_other_', '1.']);

    expect(description.operand?.items).toEqual([
      { value: '**Isabel**', authoredLabel: true },
      { value: '_other_', authoredLabel: false },
      { value: '1.', authoredLabel: false },
    ]);
    expect(withoutIsolates(description.text)).toBe(
      'Person where Choices includes Isabel, _other_, and 1.',
    );
  });

  it('draws the value of a removed option and of an unlabelled option as stored, in the preview', () => {
    const description = describeOperands(['isabel', '_other_', '1.']);
    const { container } = render(
      <RulePreview description={description} codebook={unlabelledCodebook} />,
    );
    const tokens = Array.from(
      container.querySelectorAll('[data-rule-part="value"]'),
    );

    expect(tokens.map((token) => token.textContent)).toEqual([
      'Isabel',
      '_other_',
      '1.',
    ]);
    // Only the label is drawn as Markdown.
    expect(
      tokens.map((token) => token.querySelector('strong') !== null),
    ).toEqual([true, false, false]);
    expect(
      container.querySelector('[data-rule-part="operand"]')?.textContent,
    ).toBe('Isabel, _other_, and 1.');
  });
});

/**
 * The Spanish list words are chosen by the operands as the preview shows
 * them: "e" for "y" before an /i/ sound (a label behind Markdown included),
 * and "u" for "o" before an /o/ sound.
 */
it('joins the operands in the preview by their first sounds', () => {
  const drawnIn = (
    operator: string,
    attribute: string,
    value: readonly string[],
  ) => {
    const description = describeRule({
      rule: {
        id: 'rule-1',
        type: 'node',
        options: { type: PERSON, attribute, operator, value },
      },
      codebook,
      intl: createAppIntl({ locale: 'es' }),
    });
    const { container, unmount } = render(
      <AppI18nProvider
        locale="es"
        locales={ecosystemLocales}
        manageDocument={false}
      >
        <RulePreview description={description} codebook={codebook} />
      </AppI18nProvider>,
    );
    const drawn = container.querySelector(
      '[data-rule-part="operand"]',
    )?.textContent;
    unmount();
    return drawn;
  };

  expect(drawnIn('INCLUDES', CHOICES, ['ana', 'isabel'])).toBe('Ana e Isabel');
  // An ordinal attribute's answer is one of the options, so its operands are
  // joined by "o".
  expect(drawnIn('INCLUDES', RATING, ['ana', 'olga'])).toBe('Ana u Olga');
});

/**
 * The name of the type that a rule is about is the researcher's, in the
 * protocol's language: isolated in the sentence as the sentence's text
 * isolates a value, so in a right-to-left interface a Latin name keeps its
 * punctuation at its own end, and a name with no direction of its own reads
 * right to left.
 */
it('isolates the name of the type that a rule is about', () => {
  const entityIn = (locale: string, name: string) => {
    const named: Codebook = {
      node: {
        [PERSON]: nodeTypeFixture({
          name,
          color: 'node-color-seq-2',
          shape: { default: 'square' },
          variables: {},
        }),
      },
    };
    const description = describeRule({
      rule: {
        id: 'rule-1',
        type: 'node',
        options: { type: PERSON, operator: 'EXISTS' },
      },
      codebook: named,
      intl: createAppIntl({ locale }),
    });
    const { container, unmount } = render(
      <AppI18nProvider
        locale={locale}
        locales={ecosystemLocales}
        manageDocument={false}
      >
        <RulePreview description={description} codebook={named} />
      </AppI18nProvider>,
    );
    const drawnName = container.querySelector('[data-rule-entity="node"] bdi');
    const read = [drawnName?.textContent, drawnName?.getAttribute('dir')];
    unmount();
    return read;
  };

  expect(entityIn('ar', 'team-b!')).toEqual(['team-b!', 'auto']);
  expect(entityIn('ar', '2024')).toEqual(['2024', 'rtl']);
  expect(entityIn('en', 'أصدقاء!')).toEqual(['أصدقاء!', 'auto']);
});
