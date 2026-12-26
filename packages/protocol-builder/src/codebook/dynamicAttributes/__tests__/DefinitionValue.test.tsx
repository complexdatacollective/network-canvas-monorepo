import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { testId } from '@codaco/protocol-builder-core/testing/testId';
import {
  type CodebookDynamicAttribute,
  type Functions,
} from '@codaco/protocol-validation';

import {
  AGE,
  attributeValue,
  dynamicAttributeCodebook,
  FRIEND_OWNER,
  friendRule,
  functionValue,
  KNOWS,
} from '../../../testing/dynamicAttributeProtocol.ts';
import { DefinitionSentence, DefinitionSummary } from '../DefinitionValue.tsx';

const CONDITION = testId('condition');
const FUNCTION = testId('function');
const INNER = testId('inner');

const COUNTED = {
  id: testId('rule/counted'),
  type: 'function' as const,
  options: { function: FUNCTION, operator: 'GREATER_THAN' as const, value: 2 },
};

/** The Friend nodes of the protocol, with rules and uses of functions. */
const contextWith = (functions: Functions = {}) => ({
  codebook: dynamicAttributeCodebook({
    friend: {
      functions,
      conditions: {
        [CONDITION]: {
          about: 'node',
          join: 'AND',
          rules: [
            friendRule(AGE, 'LESS_THAN', 18),
            ...(functions[FUNCTION] === undefined ? [] : [COUNTED]),
          ],
        },
      },
    },
  }),
  owner: FRIEND_OWNER,
});

const EDGES: Functions = {
  [FUNCTION]: { function: 'numberOfEdges', about: 'node', edgeType: KNOWS },
};
const BOOLEAN: CodebookDynamicAttribute = {
  name: 'x',
  type: 'boolean',
  conditionId: CONDITION,
};

describe('what a dynamic attribute is, in a list', () => {
  it('draws the rules of a Boolean as rules are drawn', () => {
    const { container } = render(
      <DefinitionSummary definition={BOOLEAN} context={contextWith(EDGES)} />,
    );
    expect(container.textContent).toBe(
      'True when age is less than 18 and Number of edges (Knows) is greater than 2',
    );
    const parts = (part: string) =>
      Array.from(
        container.querySelectorAll(`[data-rule-part="${part}"]`),
        ({ textContent }) => textContent,
      );
    expect(parts('attribute')).toEqual(['age']);
    expect(parts('function')).toEqual(['Number of edges (Knows)']);
    expect(parts('value')).toEqual(['18', '2']);
  });

  it('says what any other is in words', () => {
    const { container } = render(
      <DefinitionSummary
        definition={{ name: 'x', type: 'number', value: { number: 4 } }}
        context={contextWith()}
      />,
    );
    expect(container.textContent).toBe('4');
  });
});

describe('the sentence of the editor', () => {
  const sentence = (
    definition: CodebookDynamicAttribute | undefined,
    functions?: Functions,
    type = definition?.type,
  ) =>
    render(
      <DefinitionSentence
        type={type}
        definition={definition}
        context={contextWith(functions)}
      />,
    ).container;

  it('describes one value', () => {
    expect(
      sentence(
        { name: 'x', type: 'number', value: functionValue(FUNCTION) },
        {
          [FUNCTION]: {
            function: 'divide',
            dividend: functionValue(INNER),
            divisor: { number: 2 },
          },
          [INNER]: {
            function: 'add',
            values: [attributeValue('node', AGE), { number: 1 }],
          },
        },
      ).textContent,
    ).toBe('The value is the sum of age and 1, divided by 2.');
  });

  it('describes the rules of a Boolean', () => {
    const drawn = sentence(BOOLEAN);
    expect(drawn.textContent).toBe(
      'The value is true when age is less than 18. Otherwise it is false.',
    );
    expect(drawn.querySelectorAll('[data-rule-preview]')).toHaveLength(1);
  });

  it('describes each case, and no value', () => {
    const cases = (when: 'met' | 'notMet', otherwise?: { number: number }) =>
      sentence({
        name: 'x',
        type: 'number',
        value: {
          cases: [{ conditionId: CONDITION, when, value: { number: 1 } }],
          ...(otherwise !== undefined && { otherwise }),
        },
      });
    const met = cases('met', { number: 2 });
    expect(met.textContent).toBe(
      'The value is 1 if age is less than 18, and 2 otherwise.',
    );
    expect(met.querySelectorAll('[data-rule-preview]')).toHaveLength(1);
    expect(cases('notMet').textContent).toBe(
      'The value is 1 unless age is less than 18, and no value otherwise.',
    );
  });

  it('says what is missing', () => {
    expect(sentence(undefined, undefined, 'number').textContent).toBe(
      'The value is described here when it is complete.',
    );
    expect(sentence(undefined).textContent).toBe(
      'Select a type to set the value of this attribute.',
    );
  });
});
