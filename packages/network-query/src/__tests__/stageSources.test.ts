import { describe, expect, it } from 'vitest';

import {
  dynamicValueNameFor,
  type Stage,
  type ValuesCodebook,
  type ValuesOwner,
  withDefaultNodeLabel,
} from '@codaco/protocol-validation';

import { readDynamicValue } from '../logicInputs.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import { stageLogicSources, stageNetworkReads } from '../stageSources.ts';
import { createValueCache } from '../valueCache.ts';
import {
  attributeName,
  functionName,
  testId,
  testTypeId,
  testVariableId,
} from './textFixtures.ts';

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

  it('reads only what the interview’s dynamic attributes read outside a stage', () => {
    const counting: ValuesOwner = {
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
    };
    expect(stageNetworkReads(undefined, personWith(counting)).nodes).toBe(
      false,
    );
    expect(stageNetworkReads(undefined, { interview: counting }).nodes).toBe(
      true,
    );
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

  it('does not read the edges of a node for a rule about the edge that a form describes', () => {
    const FRIEND = testTypeId('friend');
    expect(
      stageNetworkReads(
        {
          ...STAGE,
          conditions: {
            [HAS_FRIEND]: {
              about: 'edge',
              rules: [
                {
                  type: 'edge',
                  id: testId('rule'),
                  options: { type: FRIEND, operator: 'EXISTS' },
                },
              ],
            },
          },
        },
        undefined,
      ).edges,
    ).toBe(false);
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

describe('stageLogicSources', () => {
  it('gives what the dynamic attributes of the participant and of the interview read', () => {
    const AGE = testId('dynamic age');
    const YEARS = testId('function years');
    const BORN = testVariableId('born');
    const codebook: ValuesCodebook = {
      ego: {
        variables: { [BORN]: { name: 'born', type: 'datetime' } },
        functions: {
          [YEARS]: {
            function: 'yearsSince',
            date: { value: attributeName(BORN, 'ego') },
          },
        },
        dynamicAttributes: {
          [AGE]: {
            name: 'age',
            type: 'number',
            value: { value: functionName(YEARS) },
          },
        },
      },
      interview: {
        functions: {
          [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
        },
        dynamicAttributes: {
          [REGARDING]: {
            name: 'size',
            type: 'number',
            value: { value: functionName(COUNT) },
          },
        },
      },
    };
    const values = createValueCache();
    const sources = stageLogicSources(STAGE, {
      codebook,
      egoAttributes: { [BORN]: '1990-12-25' },
      intrinsics: {},
      network: createNetworkIndex([
        { _uid: 'a', type: PERSON, attributes: {} },
      ]),
      connectivity: undefined,
      today: '2026-12-24',
      values,
    });
    expect(
      readDynamicValue(
        { kind: 'dynamicAttribute', role: 'ego', id: AGE },
        sources,
      ),
    ).toMatchObject({ value: 35 });
    expect(
      readDynamicValue(
        { kind: 'interviewDynamicAttribute', id: REGARDING },
        sources,
      ),
    ).toMatchObject({ value: 1 });
    // The value is kept in the cache that the caller gives.
    expect(values.interview.get(REGARDING)).toMatchObject({ value: 1 });
  });
});
