import { describe, expect, it } from 'vitest';

import {
  dynamicValueNameFor,
  type Stage,
  type TextReadsCodebook,
  type TextReadsDefinition,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';

import { stageNetworkReads } from '../stageSources.ts';
import { testId, testTypeId } from './textFixtures.ts';

const PERSON = testTypeId('person');
const REGARDING = testId('dynamic regarding');
const FRIENDS = testId('dynamic friends');
const COUNT = testId('function count');
const HAS_FRIEND = testId('condition has friend');

const nodeLabel = dynamicValueNameFor({ kind: 'label', role: 'node' });

const STAGE: Stage = {
  id: testId('stage'),
  type: 'Information',
  label: 'Information',
  content: { en: 'Hello' },
};

const personWith = (definition: TextReadsDefinition): TextReadsCodebook => ({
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

  it('reads the order of the nodes where a dynamic attribute shows the starting Label', () => {
    const codebook = personWith(
      withDefaultNodeLabel({
        dynamicAttributes: {
          [REGARDING]: { name: 'Regarding', text: { en: `{${nodeLabel}}` } },
        },
      }),
    );
    expect(stageNetworkReads(STAGE, codebook).nodes).toBe(true);
  });

  it('reads the edges that a condition of a dynamic attribute asks about', () => {
    const codebook = personWith({
      dynamicAttributes: {
        [FRIENDS]: {
          name: 'Friends',
          text: {
            en: `{${dynamicValueNameFor({ kind: 'condition', conditionId: HAS_FRIEND })}, select, true {a friend} other {someone}}`,
          },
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
