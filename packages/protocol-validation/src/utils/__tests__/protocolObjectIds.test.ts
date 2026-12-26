import { describe, expect, it } from 'vitest';

import { testId } from '../../__tests__/testIds.ts';
import { NodeDefinitionSchema } from '../../schemas/9/codebook/definitions.ts';
import {
  enclosingProtocolObjects,
  findMarkedObjects,
} from '../protocolObjectIds.ts';

const OPTION_COUNT = 3_000;
const LONG_KEY = 'k'.repeat(100_000);
// The search takes about 30 ms. A search that copies the key for each option
// takes about 30 s.
const LINEAR_TIME_MS = 2_000;

const elapsed = (run: () => void): number => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

const nodeWithOptions = (key: string, options: unknown[]) => ({
  variables: { [key]: { type: 'categorical', options } },
});

describe('marked objects under a long record key', () => {
  it('finds each of many objects in linear time', () => {
    const value = nodeWithOptions(
      LONG_KEY,
      Array.from({ length: OPTION_COUNT }, () => ({})),
    );
    let found: ReturnType<typeof findMarkedObjects> = [];

    expect(
      elapsed(() => {
        found = findMarkedObjects(NodeDefinitionSchema, value);
      }),
    ).toBeLessThan(LINEAR_TIME_MS);
    expect(found).toHaveLength(OPTION_COUNT);
  });

  it('finds the object that encloses each of many paths in linear time', () => {
    const options = Array.from({ length: OPTION_COUNT }, (_, index) => ({
      id: testId(`option/${index}`),
    }));
    const value = nodeWithOptions(LONG_KEY, options);
    const paths = options.map((_, index) => [
      'variables',
      LONG_KEY,
      'options',
      index,
      'label',
    ]);
    let objects: ReturnType<typeof enclosingProtocolObjects> = [];

    expect(
      elapsed(() => {
        objects = enclosingProtocolObjects(NodeDefinitionSchema, value, paths);
      }),
    ).toBeLessThan(LINEAR_TIME_MS);
    expect(objects.map((object) => object?.id)).toEqual(
      options.map(({ id }) => id),
    );
  });
});

describe('enclosingProtocolObjects', () => {
  it('gives the nearest object, and nothing for a path outside every object', () => {
    const id = testId('option');
    const value = nodeWithOptions('attribute', [{ id }]);
    const optionPath = ['variables', 'attribute', 'options', 0];

    expect(
      enclosingProtocolObjects(NodeDefinitionSchema, value, [
        optionPath,
        [...optionPath, 'label', 'en'],
        ['variables', 'attribute', 'options', 1],
        ['variables', 'attribute', 'options'],
        [],
      ]),
    ).toEqual([
      { id, path: optionPath },
      { id, path: optionPath },
      undefined,
      undefined,
      undefined,
    ]);
  });
});
