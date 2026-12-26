import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
} from '@codaco/protocol-builder-core/testing/testId';
import {
  type Codebook,
  dynamicValueNameFor,
  labelRef,
} from '@codaco/protocol-validation';
import {
  dynamicAttributeName,
  functionName,
  interviewDynamicAttributeName,
  nodeTypeFixture,
} from '@codaco/protocol-validation/testing';

import { mayReadValue, readsDynamicAttribute } from '../definitionReads.ts';

const PERSON = testTypeId('person');
const SHOWS_LABEL = testId('dynamic/shows label');
const FIXED = testId('dynamic/fixed');
const TOTAL = testId('dynamic/total');
const COUNTS_LABEL = testId('function/counts label');
const COUNTS_FIXED = testId('function/counts fixed');

const add = (id: string) => ({
  function: 'add' as const,
  values: [{ value: dynamicAttributeName('node', id) }, { number: 1 }],
});

/** A Person with a dynamic attribute that reads its Label, as no valid one does. */
const CODEBOOK: Codebook = {
  node: {
    [PERSON]: nodeTypeFixture({
      name: 'Person',
      variables: {},
      dynamicAttributes: {
        [SHOWS_LABEL]: {
          name: 'Shows label',
          type: 'number',
          value: {
            value: dynamicValueNameFor({ kind: 'label', role: 'node' }),
          },
        },
        [FIXED]: { name: 'Fixed', type: 'number', value: { number: 1 } },
      },
      functions: {
        [COUNTS_LABEL]: add(SHOWS_LABEL),
        [COUNTS_FIXED]: add(FIXED),
      },
    }),
  },
  interview: {
    dynamicAttributes: {
      [TOTAL]: { name: 'Total', type: 'number', value: { number: 1 } },
    },
  },
};

describe('the values that a definition may read', () => {
  it('are, for a Label, all but the dynamic attributes and functions that read it', () => {
    const mayRead = mayReadValue(CODEBOOK, labelRef(PERSON));

    expect(mayRead(dynamicAttributeName('node', SHOWS_LABEL))).toBe(false);
    expect(mayRead(functionName(COUNTS_LABEL))).toBe(false);
    expect(mayRead(dynamicAttributeName('node', FIXED))).toBe(true);
    expect(mayRead(functionName(COUNTS_FIXED))).toBe(true);
    expect(mayRead(interviewDynamicAttributeName(TOTAL))).toBe(true);
  });

  it('are, for a dynamic attribute, not itself and not what reads it', () => {
    const reads = readsDynamicAttribute(
      CODEBOOK,
      { entity: 'node', type: PERSON },
      FIXED,
    );

    expect(reads(dynamicAttributeName('node', FIXED))).toBe(true);
    expect(reads(functionName(COUNTS_FIXED))).toBe(true);
    expect(reads(functionName(COUNTS_LABEL))).toBe(false);
    expect(reads(interviewDynamicAttributeName(TOTAL))).toBe(false);
  });
});
