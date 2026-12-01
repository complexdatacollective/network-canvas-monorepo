import { describe, expect, it } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { promptListDropSound } from '../promptListDrop';

// The people that a drag on a prompt's list carries, as they are in the list
// or the roster that they are dragged from.

// A person in the network, from a name generator's panel of people named
// for other questions.
const networkNode: NcNode = {
  [entityPrimaryKeyProperty]: 'a',
  type: 'person',
  [entityAttributesProperty]: { name: 'Alex' },
  promptIDs: ['earlier-prompt'],
  stageId: 'earlier-stage',
};

// A person from a roster asset, from a name generator's panel, or from the
// roster of a roster name generator.
const externalNode: NcNode = {
  [entityPrimaryKeyProperty]: 'b',
  type: 'person',
  [entityAttributesProperty]: { name: 'Blake' },
};

describe('promptListDropSound', () => {
  it('is the sound of adding a person for a drop that adds a new node: a person from a roster or other external data', () => {
    expect(promptListDropSound([externalNode])).toBe('create-node');
  });

  it('is toggle-on for a drop that adds a person already in the network to the prompt', () => {
    expect(promptListDropSound([networkNode])).toBe('toggle-on');
  });

  it('is decided by the first person of a drop of several, who come from one place', () => {
    expect(promptListDropSound([networkNode, networkNode])).toBe('toggle-on');
    expect(promptListDropSound([externalNode, externalNode])).toBe(
      'create-node',
    );
  });
});
