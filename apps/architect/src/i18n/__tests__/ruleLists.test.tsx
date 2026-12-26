import { act, cleanup, render, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';

import { useAppIntl } from '@codaco/app-i18n/react';
import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import { describeRule } from '@codaco/protocol-builder/rules/ruleDescription';
import RulePreview from '@codaco/protocol-builder/rules/RulePreview';
import type { Codebook } from '@codaco/protocol-validation';
import { withDefaultNodeLabel } from '@codaco/protocol-validation/testing';
import { architectCatalogSource } from '~/locales/catalogs';

import { ArchitectI18nProvider } from '../ArchitectI18nProvider';
import { ARCHITECT_LOCALE_KEY } from '../preference';

// The provider shows a language once its catalog has loaded. Loading these
// up front lets a switch to either render synchronously, as the assertions
// below expect.
beforeAll(() =>
  Promise.all([
    architectCatalogSource.load('es'),
    architectCatalogSource.load('en-GB'),
  ]),
);

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

function selectLocale(locale: string) {
  act(() => {
    localStorage.setItem(ARCHITECT_LOCALE_KEY, locale);
    window.dispatchEvent(
      new StorageEvent('storage', { key: ARCHITECT_LOCALE_KEY }),
    );
  });
}

/**
 * A rule as each of the two surfaces that read one renders it: `default` is
 * the rule list inside the stage editor, `summary` the printable protocol
 * summary. Both go through the builder package, which is the point — the
 * sentence is one implementation and only its surrounding markup differs.
 */
function RuleSentence({
  rule,
  codebook,
  variant,
}: {
  rule: unknown;
  codebook: Codebook;
  variant?: 'default' | 'summary';
}) {
  const intl = useAppIntl();
  return (
    <RulePreview
      codebook={codebook}
      description={describeRule({ rule, codebook, intl })}
      variant={variant}
    />
  );
}

// The fixtures below are written as codebooks and read as ones; nothing is
// narrowed from a wider type, so each cast is the shape's own declaration.
const PERSON = testTypeId('person');
const GROUPS = testVariableId('groups');

const asCodebook = (value: object): Codebook =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  value as unknown as Codebook;

it.each(['default', 'summary'] as const)(
  'formats the whole %s operand list across languages while retaining duplicate labels, markup, and stored values',
  (variant) => {
    const rule = {
      id: 'authored-rule',
      type: 'node',
      options: {
        type: PERSON,
        attribute: GROUPS,
        operator: 'INCLUDES',
        value: ['first', 'second', 'third'],
      },
    };
    const codebook = asCodebook({
      node: {
        [PERSON]: withDefaultNodeLabel({
          name: 'Authored_Person',
          color: 'node-color-seq-1',
          shape: { default: 'circle' },
          variables: {
            [GROUPS]: {
              name: 'Authored_Groups',
              type: 'categorical',
              options: [
                { value: 'first', label: { en: 'Bravo' } },
                { value: 'second', label: { en: '**Bravo**' } },
                {
                  value: 'third',
                  label: { en: '[Isabel](https://example.org/authored)' },
                },
              ],
            },
          },
        }),
      },
    });
    const original = structuredClone(rule);
    const { container } = render(
      <ArchitectI18nProvider>
        <RuleSentence rule={rule} codebook={codebook} variant={variant} />
      </ArchitectI18nProvider>,
    );
    const tokens = Array.from(
      container.querySelectorAll<HTMLElement>('[data-rule-part="value"]'),
    );
    expect(tokens).toHaveLength(3);
    const [first, second, third] = tokens;
    if (!first || !second || !third || !first.parentElement) {
      throw new Error('Expected three authored tokens in one operand list');
    }
    const operand = first.parentElement;
    for (const [locale, expected] of [
      ['en', 'Bravo, Bravo, and Isabel'],
      ['es', 'Bravo, Bravo e Isabel'],
      ['en-GB', 'Bravo, Bravo and Isabel'],
    ]) {
      if (!locale || !expected) throw new Error('Missing locale expectation');
      selectLocale(locale);
      expect(operand).toHaveTextContent(expected);
      const currentTokens = Array.from(
        container.querySelectorAll('[data-rule-part="value"]'),
      );
      expect(currentTokens).toHaveLength(tokens.length);
      currentTokens.forEach((token, index) => {
        expect(token).toBe(tokens[index]);
      });
      expect(second.querySelector('strong')).toHaveTextContent('Bravo');
      // An option label is one line, which shows a link as its words.
      expect(within(third).queryByRole('link')).not.toBeInTheDocument();
      expect(third).toHaveTextContent('Isabel');
      expect(rule).toEqual(original);
    }
  },
);

it.each(['default', 'summary'] as const)(
  'reads the options of a %s ordinal rule as ones that the answer is one of, in each language',
  (variant) => {
    const { container } = render(
      <ArchitectI18nProvider>
        <RuleSentence
          variant={variant}
          rule={{
            id: 'authored-rule',
            type: 'node',
            options: {
              type: PERSON,
              attribute: GROUPS,
              operator: 'INCLUDES',
              value: ['weak', 'strong'],
            },
          }}
          codebook={asCodebook({
            node: {
              [PERSON]: withDefaultNodeLabel({
                name: 'Authored_Person',
                color: 'node-color-seq-1',
                shape: { default: 'circle' },
                variables: {
                  [GROUPS]: {
                    name: 'Authored_Strength',
                    type: 'ordinal',
                    options: [
                      { value: 'weak', label: { en: 'Weak' } },
                      { value: 'strong', label: { en: 'Strong' } },
                    ],
                  },
                },
              }),
            },
          })}
        />
      </ArchitectI18nProvider>,
    );
    const operand = () =>
      container.querySelector('[data-rule-part="operand"]')?.textContent;
    expect(operand()).toBe('Weak or Strong');
    selectLocale('es');
    expect(operand()).toBe('Weak o Strong');
  },
);

it('retains literal numeric option operands while formatting their surrounding list', () => {
  const values = [12345, 0];
  const { container } = render(
    <ArchitectI18nProvider>
      <RuleSentence
        rule={{
          id: 'authored-rule',
          type: 'ego',
          options: {
            attribute: GROUPS,
            operator: 'INCLUDES',
            value: values,
          },
        }}
        codebook={asCodebook({
          ego: {
            variables: {
              [GROUPS]: {
                name: 'Authored_Groups',
                type: 'categorical',
                // Numeric option values with no label of their own: the
                // operand a rule stores is the option VALUE, and these are
                // the ones a list formatter could quietly localise.
                options: [
                  { value: 12345, label: '' },
                  { value: 0, label: '' },
                ],
              },
            },
          },
        })}
      />
    </ArchitectI18nProvider>,
  );
  expect(container).toHaveTextContent('12345 and 0');
  selectLocale('es');
  expect(container).toHaveTextContent('12345 y 0');
  expect(
    Array.from(container.querySelectorAll('[data-rule-part="value"]')).map(
      (token) => token.textContent,
    ),
  ).toEqual(['12345', '0']);
  expect(values).toEqual([12345, 0]);
});

it.each([
  ['tildes', '~~Isabel~~', '~~Isabel~~', 'y'],
  ['one tilde on each side', '~Isabel~', '~Isabel~', 'y'],
  ['inline HTML', '<em>Isabel</em>', '<em>Isabel</em>', 'y'],
  ['an HTML element', '<span>Isabel</span>', '<span>Isabel</span>', 'y'],
  [
    'a script element',
    '<script>Zulu</script>Isabel',
    '<script>Zulu</script>Isabel',
    'y',
  ],
  ['emphasis', '*Isabel*', 'Isabel', 'e'],
  ['numeric entity', '&#73;sabel', 'Isabel', 'e'],
  ['named entity', 'Isabel &amp; Irene', 'Isabel & Irene', 'e'],
  [
    'reference link',
    '[Isabel][person]\n\n[person]: https://example.org',
    'Isabel',
    'e',
  ],
  [
    'discarded image',
    '![unspoken](https://example.org/image.png)Isabel',
    'Isabel',
    'e',
  ],
  ['unwrapped code', '`Isabel`', 'Isabel', 'e'],
  ['emoji', '❤️ Isabel', '❤️ Isabel', 'y'],
  ['emoji shortcode', ':heart: Isabel', ':heart: Isabel', 'y'],
  ['escaped syntax', '\\~\\~Isabel\\~\\~', '~~Isabel~~', 'y'],
])(
  'uses the displayed %s label for both rule-list variants without rewriting its source',
  (_kind, label, displayed, spanishConjunction) => {
    if (!label || !displayed || !spanishConjunction) {
      throw new Error('Expected a complete Markdown label case');
    }
    const values = ['bravo', 'isabel'];
    const original = [...values];
    const rule = {
      id: 'authored-rule',
      type: 'ego',
      options: {
        attribute: GROUPS,
        operator: 'INCLUDES',
        value: values,
      },
    };
    const codebook = asCodebook({
      ego: {
        variables: {
          [GROUPS]: {
            name: 'Authored_Groups',
            type: 'categorical',
            options: [
              { value: 'bravo', label: { en: 'Bravo' } },
              { value: 'isabel', label: { en: label } },
            ],
          },
        },
      },
    });
    const { container } = render(
      <ArchitectI18nProvider>
        {(['default', 'summary'] as const).map((variant) => (
          <RuleSentence
            key={variant}
            rule={rule}
            codebook={codebook}
            variant={variant}
          />
        ))}
      </ArchitectI18nProvider>,
    );
    for (const locale of ['en', 'es', 'en-GB']) {
      selectLocale(locale);
      const tokens = Array.from(
        container.querySelectorAll('[data-rule-part="value"]'),
      );
      expect(tokens).toHaveLength(4);
      const conjunction = locale === 'es' ? spanishConjunction : 'and';
      for (const offset of [0, 2]) {
        const first = tokens[offset];
        const second = tokens[offset + 1];
        expect(second?.textContent).toBe(displayed);
        expect(first?.parentElement).toHaveTextContent(
          `Bravo ${conjunction} ${displayed}`,
        );
      }
      expect(values).toEqual(original);
    }
  },
);
