import { describe, expect, it } from 'vitest';

import type { NcNode } from '@codaco/shared-consts';

import { createNetworkIndex } from '../networkIndex.ts';

const node = (id: string, type: string): NcNode => ({
  _uid: id,
  type,
  attributes: {},
});

describe('createNetworkIndex', () => {
  const nodes = [
    node('a', 'person'),
    node('x', 'place'),
    node('b', 'person'),
    node('c', 'person'),
  ];

  it('numbers each node among the nodes of its type, in the order they were added', () => {
    const index = createNetworkIndex(nodes);
    expect(index.positionOf('a')).toBe(1);
    expect(index.positionOf('b')).toBe(2);
    expect(index.positionOf('c')).toBe(3);
    expect(index.positionOf('x')).toBe(1);
    expect(index.positionOf('gone')).toBeUndefined();
  });

  it('numbers each node among all the nodes, whatever their type', () => {
    const index = createNetworkIndex(nodes);
    expect(index.overallPositionOf('a')).toBe(1);
    expect(index.overallPositionOf('x')).toBe(2);
    expect(index.overallPositionOf('b')).toBe(3);
    expect(index.overallPositionOf('c')).toBe(4);
    expect(index.overallPositionOf('gone')).toBeUndefined();
  });

  it('renumbers the nodes added after a node that is deleted', () => {
    const index = createNetworkIndex(nodes.filter(({ _uid }) => _uid !== 'a'));
    expect(index.positionOf('b')).toBe(1);
    expect(index.positionOf('c')).toBe(2);
  });

  it('counts the nodes of each type', () => {
    const index = createNetworkIndex(nodes);
    expect(index.countOf('person')).toBe(3);
    expect(index.countOf('place')).toBe(1);
    expect(index.countOf('pet')).toBe(0);
  });

  it('changes a type’s signature only when its order or count changes', () => {
    const before = createNetworkIndex(nodes);
    const placeAdded = createNetworkIndex([...nodes, node('y', 'place')]);
    expect(placeAdded.orderSignature('person')).toBe(
      before.orderSignature('person'),
    );
    expect(placeAdded.orderSignature('place')).not.toBe(
      before.orderSignature('place'),
    );
    const reordered = createNetworkIndex([
      nodes[2] ?? node('b', 'person'),
      ...nodes.filter(({ _uid }) => _uid !== 'b'),
    ]);
    expect(reordered.orderSignature('person')).not.toBe(
      before.orderSignature('person'),
    );
  });

  it('is built once for each list of nodes', () => {
    expect(createNetworkIndex(nodes)).toBe(createNetworkIndex(nodes));
    expect(createNetworkIndex([...nodes])).not.toBe(createNetworkIndex(nodes));
  });
});
