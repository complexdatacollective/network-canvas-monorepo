import { describe, expect, it } from 'vitest';

import {
  dynamicValueNameFor,
  type Stage,
  type ValuesCodebook,
  type ValuesOwner,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';

import { stageNetworkReads } from '../stageSources.ts';
import { testId, testTypeId } from './textFixtures.ts';

const PERSON = testTypeId('person');
const REGARDING = testId('dynamic regarding');
const FRIENDS = testId('dynamic friends');
const COUNT = testId('function count');
const HAS_FRIEND = testId('condition has friend');

const STAGE: Stage = {
  id: testId('stage'),
  type: 'Information',
  label: 'Information',
  content: { en: 'Hello' },
};

const personWith = (definition: ValuesOwner): ValuesCodebook => ({
  node: { [PERSON]: definition },
});

describe('stageNetworkReads', () => {
  it('reads nothing of the network for a stage whose text reads none of it', () => {
    expect(
      stageNetworkReads(STAGE, personWith(withDefaultNodeLabel({}))),
    ).toEqual({
      edges: false,
      nodes: false,
    });
  });

  it('reads the order of the nodes through a function that a dynamic attribute takes', () => {
    const codebook = personWith({
      functions: { [COUNT]: { function: 'nodeNumber', about: 'node' } },
      dynamicAttributes: {
        [REGARDING]: {
          name: 'Position',
          type: 'number',
          value: {
            value: dynamicValueNameFor({ kind: 'function', id: COUNT }),
          },
        },
      },
    });
    expect(stageNetworkReads(STAGE, codebook)).toEqual({
      edges: false,
      nodes: true,
    });
  });

  it('reads the number of nodes that a dynamic attribute of the interview counts', () => {
    const codebook: ValuesCodebook = {
      ...personWith({}),
      interview: {
        functions: {
          [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
        },
        dynamicAttributes: {
          [REGARDING]: {
            name: 'Network size',
            type: 'number',
            value: {
              value: dynamicValueNameFor({ kind: 'function', id: COUNT }),
            },
          },
        },
      },
    };
    expect(stageNetworkReads(STAGE, codebook)).toEqual({
      edges: false,
      nodes: true,
    });
  });

  it('reads the edges that a condition of a dynamic attribute asks about', () => {
    const codebook = personWith({
      dynamicAttributes: {
        [FRIENDS]: {
          name: 'Friends',
          type: 'boolean',
          conditionId: HAS_FRIEND,
        },
      },
      conditions: {
        [HAS_FRIEND]: {
          about: 'node',
          rules: [
            {
              type: 'edge',
              id: testId('rule'),
              options: { type: testTypeId('friend'), operator: 'EXISTS' },
            },
          ],
        },
      },
    });
    expect(stageNetworkReads(STAGE, codebook)).toEqual({
      edges: true,
      nodes: false,
    });
  });

  it('reads what the stage’s own functions read', () => {
    expect(
      stageNetworkReads(
        {
          ...STAGE,
          functions: {
            [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
          },
        },
        personWith({}),
      ).nodes,
    ).toBe(true);
  });
});
