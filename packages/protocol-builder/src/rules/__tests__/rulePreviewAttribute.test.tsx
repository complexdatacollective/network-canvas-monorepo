import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';

import { enIntl } from '../../testing/i18n.ts';
import { describeRule } from '../ruleDescription.ts';
import RulePreview from '../RulePreview.tsx';
import { testCodebook } from './fixtures.ts';

const PERSON = testTypeId('person');
const AGE = testVariableId('age');
const MOOD = testVariableId('mood');
const GONE = testVariableId('gone_from_the_codebook');
const HOME = testVariableId('home');

/**
 * The attribute in a rule sentence is the builder's one attribute pill, in
 * the small size of rule summaries: a rule read back with an outline chip was
 * the one place in the builder where an attribute did not look like one.
 * Asserted through what the pill says about itself (its kind, its accent and
 * its mark) rather than through its layout.
 */
const ruleAbout = (attribute: string) => ({
  id: 'rule-1',
  type: 'node',
  options: {
    type: PERSON,
    attribute,
    operator: 'GREATER_THAN',
    value: 30,
  },
});

const previewOf = (attribute: string) =>
  render(
    <RulePreview
      codebook={testCodebook}
      description={describeRule({
        rule: ruleAbout(attribute),
        codebook: testCodebook,
        intl: enIntl,
      })}
    />,
  );

const pillIn = (part: HTMLElement) => {
  const pill = part.querySelector<HTMLElement>('data');
  if (pill === null) throw new Error('The rule drew no attribute pill.');
  return pill;
};

const attributePart = () => {
  const part = document.querySelector<HTMLElement>(
    '[data-rule-part="attribute"]',
  );
  if (part === null) throw new Error('The rule named no attribute.');
  return part;
};

describe('the attribute in a rule sentence', () => {
  it('is drawn as the attribute pill, in the accent of its kind of answer', () => {
    previewOf(AGE);
    const pill = pillIn(attributePart());

    // `--paradise-pink` is the number accent in `VariablePill`'s own
    // table, which that component's test pins against the icon files.
    expect(pill).toHaveClass(
      '[--variable-pill-accent:oklch(var(--paradise-pink))]',
    );
    expect(pill).toHaveAttribute('data-attribute-type', 'number');
    expect(pill).toHaveAttribute('data-variable-pill-size', 'sm');
    expect(pill).toHaveClass('variable-pill');
    // The icon is the other half of what the pill says without words, and an
    // outline chip has none.
    expect(pill.querySelector('img')).toBeInTheDocument();
    expect(pill).toHaveTextContent('Age');
  });

  it('still says in words what kind of answer it is', () => {
    previewOf(MOOD);

    expect(screen.getByLabelText('Mood (attribute type: Categorical)')).toBe(
      attributePart(),
    );
  });

  it('draws a layout with the layout mark and calls it a layout', () => {
    previewOf(HOME);
    const part = attributePart();
    const pill = pillIn(part);

    expect(pill).toHaveAttribute('data-attribute-type', 'layout');
    expect(pill).toHaveClass(
      '[--variable-pill-accent:oklch(var(--purple-pizazz))]',
    );
    expect(part).toHaveAttribute('aria-label', 'Home (layout)');
  });

  it('wears the destructive accent when the codebook no longer has it', () => {
    previewOf(GONE);
    const part = attributePart();
    const pill = pillIn(part);

    expect(pill).toHaveAttribute('data-attribute-missing', '');
    expect(pill).toHaveClass('[--variable-pill-accent:var(--destructive)]');
    // Visible AND described: a researcher who cannot see the accent is told
    // why the rule cannot be read back.
    expect(part).toHaveAttribute(
      'aria-label',
      `${GONE} (attribute is no longer in the codebook)`,
    );
  });

  it('leaves an attribute the codebook still has unmarked', () => {
    previewOf(AGE);

    expect(pillIn(attributePart())).not.toHaveAttribute(
      'data-attribute-missing',
    );
  });
});

/**
 * A rule that asks only whether an attribute has an answer reads as a whole
 * sentence in the list, with its comparison after the attribute, as in every
 * other attribute rule. It used to end at the attribute ("Person where Age"),
 * which read as a rule that had not been finished.
 */
describe('a rule about whether an attribute has an answer', () => {
  const presencePreview = (operator: 'EXISTS' | 'NOT_EXISTS') =>
    render(
      <RulePreview
        codebook={testCodebook}
        description={describeRule({
          rule: {
            id: 'rule-1',
            type: 'node',
            options: { type: PERSON, attribute: AGE, operator },
          },
          codebook: testCodebook,
          intl: enIntl,
        })}
      />,
    );

  it.each([
    ['EXISTS', 'has an answer'],
    ['NOT_EXISTS', 'has no answer'],
  ] as const)(
    'names the %s comparison after the attribute',
    (operator, words) => {
      const { container } = presencePreview(operator);
      const subject = container.querySelector('[data-rule-part="subject"]');
      const comparison = container.querySelector('[data-rule-part="operator"]');

      // The attribute is in the subject, and the comparison follows it.
      expect(subject?.querySelector('[data-rule-part="attribute"]')).toBe(
        attributePart(),
      );
      expect(comparison).toHaveTextContent(words);
      expect(
        attributePart().compareDocumentPosition(comparison as Node) &
          globalThis.Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    },
  );
});
