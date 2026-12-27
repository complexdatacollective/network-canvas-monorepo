import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  FIRST_STRONG_ISOLATE,
  LEFT_TO_RIGHT_ISOLATE,
  POP_DIRECTIONAL_ISOLATE,
  RIGHT_TO_LEFT_ISOLATE,
} from '@codaco/app-i18n/messages';

import { EdgeGlyph } from '../../fields/EdgeTypeChip.tsx';
import { enIntl } from '../../testing/i18n.ts';
import { exampleReading, RULE_EXAMPLES } from '../../testing/ruleExamples.ts';
import ConditionPreview from '../ConditionPreview.tsx';
import { describeRule } from '../ruleDescription.ts';
import RulePreview from '../RulePreview.tsx';
import {
  shortConditionSentence,
  shortRuleSentence,
} from '../shortRuleSentence.ts';

const READING = exampleReading(enIntl);
const EXAMPLES = Object.entries(RULE_EXAMPLES);

/** A string without the isolates that a drawing has elements for. */
const words = (text: string) =>
  [
    FIRST_STRONG_ISOLATE,
    LEFT_TO_RIGHT_ISOLATE,
    RIGHT_TO_LEFT_ISOLATE,
    POP_DIRECTIONAL_ISOLATE,
  ].reduce((rest, isolate) => rest.replaceAll(isolate, ''), text);

const drawn = (kind: keyof typeof RULE_EXAMPLES, brief = false) => {
  const { container } = render(
    <RulePreview
      description={describeRule({
        ...READING,
        rule: RULE_EXAMPLES[kind],
        intl: enIntl,
      })}
      codebook={READING.codebook}
      brief={brief}
    />,
  );
  return container;
};

const parts = (container: HTMLElement, part: string) =>
  Array.from(container.querySelectorAll(`[data-rule-part="${part}"]`));

describe('the drawing of a rule', () => {
  it.each(EXAMPLES)('in full, says what the sentence says: %s', (_, rule) => {
    const description = describeRule({ ...READING, rule, intl: enIntl });
    const { container } = render(
      <RulePreview description={description} codebook={READING.codebook} />,
    );
    expect(container.textContent).toBe(words(description.text));
  });

  it.each(EXAMPLES)('in brief, says what the sentence says: %s', (_, rule) => {
    const { container } = render(
      <RulePreview
        description={describeRule({ ...READING, rule, intl: enIntl })}
        codebook={READING.codebook}
        brief
      />,
    );
    expect(container.textContent).toBe(
      words(shortRuleSentence(enIntl, rule, READING)),
    );
  });

  it.each([false, true])(
    'draws an attribute as its pill and each value as a token (brief: %s)',
    (brief) => {
      const rule = drawn('Several values', brief);
      const [attribute] = parts(rule, 'attribute');
      expect(
        attribute?.querySelector('data[data-attribute-type="categorical"]'),
      ).toHaveTextContent('hobbies');
      expect(
        parts(rule, 'value').map(({ tagName, textContent }) => [
          tagName,
          textContent,
        ]),
      ).toEqual([
        ['BDI', 'Music'],
        ['BDI', 'Team sports, such as football or netball'],
      ]);
      expect(rule.querySelector('button')).toBeNull();
    },
  );

  it.each([false, true])(
    'names a Boolean value, whatever its answer is labelled (brief: %s)',
    (brief) => {
      const [value] = parts(drawn('A Boolean value', brief), 'value');
      expect(value?.textContent).toBe('true');
    },
  );

  it('draws the edge of an edge type in the pill of a function as it is drawn elsewhere', () => {
    const { container } = render(
      <EdgeGlyph arrows="none" endpoints className="" />,
    );
    const mark = parts(drawn('A function'), 'function')[0]?.querySelector(
      '[data-edge-type] svg',
    );
    expect(mark?.innerHTML).toBe(container.querySelector('svg')?.innerHTML);
  });

  it('draws a function as its pill, with the mark of the edge type that it counts', () => {
    const [compared] = parts(drawn('A function'), 'function');
    expect(compared).toHaveAttribute(
      'aria-label',
      'Number of edges (Knows) (function)',
    );
    expect(compared?.querySelector('[data-edge-type]')).toHaveTextContent(
      'Knows',
    );
  });

  it('draws the glyph of the entity type that a rule names, except in brief', () => {
    const glyphOf = (container: HTMLElement) =>
      container.querySelector('[data-rule-entity-glyph]');
    expect(glyphOf(drawn('An attribute of a node'))).toHaveAttribute(
      'data-rule-entity-glyph',
      'node',
    );
    expect(glyphOf(drawn('An attribute of an edge'))).toHaveAttribute(
      'data-rule-entity-glyph',
      'edge',
    );
    expect(glyphOf(drawn('An attribute of a node', true))).toBeNull();
  });
});

describe('the drawing of the rules of a condition', () => {
  it.each(['AND', 'OR'] as const)(
    'joins them as the sentence does: %s',
    (join) => {
      const condition = { rules: Object.values(RULE_EXAMPLES), join };
      const { container } = render(
        <ConditionPreview condition={{ ...condition, reading: READING }} />,
      );
      expect(container.textContent).toBe(
        words(shortConditionSentence(enIntl, condition, READING)),
      );
      expect(container.querySelectorAll('[data-rule-preview]')).toHaveLength(
        condition.rules.length,
      );
    },
  );
});
