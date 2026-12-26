import { describe, expect, it } from 'vitest';

import {
  type Codebook,
  dynamicValueNameFor,
} from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';
import type { NcNetwork } from '@codaco/shared-consts';

import { currentProtocolLanguages } from '../../__tests__/protocolLanguagesFixture';
import {
  testObjectId,
  testTypeId,
  testVariableId,
} from '../../__tests__/testIds';
import { exportedInterviewValues } from '../../utils/exportedInterviewValues';
import { addDynamicAttributeValues } from '../addDynamicAttributeValues';

const PERSON = testTypeId('person');
const NAME = testVariableId('name');
const SHOWN = testObjectId('shown');
const COUNT = testObjectId('count');
const COUNTED = testObjectId('counted');

const codebook: Codebook = {
  node: {
    [PERSON]: {
      ...nodeTypeFixture({
        variables: { [NAME]: { name: 'name', type: 'text' } },
      }),
      dynamicAttributes: {
        [SHOWN]: {
          name: 'shown',
          type: 'text',
          value: {
            value: dynamicValueNameFor({
              kind: 'attribute',
              role: 'node',
              variableId: NAME,
            }),
          },
        },
      },
    },
  },
  interview: {
    dynamicAttributes: {
      [COUNT]: {
        name: 'count',
        type: 'number',
        value: {
          value: dynamicValueNameFor({ kind: 'function', id: COUNTED }),
        },
      },
    },
    functions: { [COUNTED]: { function: 'numberOfNodes', nodeType: PERSON } },
  },
};

const protocol = { hash: 'h', name: 'Study', codebook, layoutNodeTypes: {} };

const deepFreeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null) {
    for (const each of Object.values(value)) deepFreeze(each);
    Object.freeze(value);
  }
  return value;
};

const network = (): NcNetwork => ({
  nodes: [
    // An answer that has the id of the dynamic attribute is replaced.
    { _uid: 'a', type: PERSON, attributes: { [NAME]: 'Ada', [SHOWN]: 'old' } },
    { _uid: 'b', type: PERSON, attributes: {} },
    { _uid: 'c', type: 'constructor', attributes: {} },
  ],
  edges: [],
  ego: { _uid: 'ego', attributes: {} },
});

describe('addDynamicAttributeValues', () => {
  it('adds the values to a copy of the network, those of the interview to the participant', () => {
    const given = deepFreeze(network());
    const added = addDynamicAttributeValues(
      given,
      { ...protocol, ...currentProtocolLanguages },
      '2025-01-02',
      {},
    );
    expect(added.nodes.map(({ attributes }) => attributes)).toEqual([
      { [NAME]: 'Ada', [SHOWN]: 'Ada' },
      {},
      {},
    ]);
    expect(added.ego.attributes).toEqual({ [COUNT]: 2 });
    expect(given).toEqual(network());
  });

  it('gives a dynamic attribute of the interview its ID and the name of its protocol', () => {
    const identified: Codebook = {
      interview: {
        dynamicAttributes: {
          [SHOWN]: {
            name: 'interview',
            type: 'text',
            value: { value: 'interviewId' },
          },
          [COUNT]: {
            name: 'protocol',
            type: 'text',
            value: { value: 'protocolName' },
          },
        },
      },
    };
    expect(
      addDynamicAttributeValues(
        network(),
        { ...protocol, codebook: identified, ...currentProtocolLanguages },
        '2025-01-02',
        exportedInterviewValues({
          sessionId: 'interview-1',
          protocolName: 'Study',
        }),
      ).ego.attributes,
    ).toEqual({ [SHOWN]: 'interview-1', [COUNT]: 'Study' });
  });

  it('adds nothing for a schema 8 protocol', () => {
    const given = network();
    expect(
      addDynamicAttributeValues(
        given,
        { ...protocol, schemaVersion: 8 },
        '2025-01-02',
        {},
      ),
    ).toBe(given);
  });
});
