import { describe, expect, it } from 'vitest';

import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { buildConnectivityIndex } from '../connectivity.ts';

const PERSON = 'person';
const PLACE = 'place';
const KNOWS = 'knows';
const LIKES = 'likes';
const VISITS = 'visits';

const node = (id: string, type = PERSON): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  [entityAttributesProperty]: {},
  type,
});

const edge = (id: string, from: string, to: string, type = KNOWS): NcEdge => ({
  [entityPrimaryKeyProperty]: id,
  [entityAttributesProperty]: {},
  type,
  from,
  to,
});

describe('buildConnectivityIndex', () => {
  const nodes = [node('a'), node('b'), node('c'), node('p', PLACE)];
  const edges = [
    edge('1', 'a', 'b'),
    edge('2', 'a', 'c', LIKES),
    edge('3', 'a', 'a'),
    edge('4', 'a', 'p', VISITS),
  ];
  const index = buildConnectivityIndex(nodes, edges);

  it('counts each edge of a node once, whichever end it is', () => {
    expect(index.degree('a')).toBe(4);
    expect(index.degree('b')).toBe(1);
    expect(index.degree('nobody')).toBe(0);
  });

  it('counts the edges of one type', () => {
    expect(index.degree('a', KNOWS)).toBe(2);
    expect(index.degree('c', KNOWS)).toBe(0);
    expect(index.degree('c', LIKES)).toBe(1);
  });

  it('gives the fewest and the most among the nodes of one type', () => {
    expect(index.extremes(PERSON)).toEqual({ min: 1, max: 4 });
    expect(index.extremes(PERSON, LIKES)).toEqual({ min: 0, max: 1 });
    expect(index.extremes(PLACE)).toEqual({ min: 1, max: 1 });
    expect(index.extremes('nothing')).toEqual({ min: 0, max: 0 });
  });

  it('lists the edges that join a node to another', () => {
    expect(index.edgesOf('c').map((each) => each.type)).toEqual([LIKES]);
    expect(index.edgesOf('nobody')).toEqual([]);
  });

  it('gives the type of a node in the network', () => {
    expect(index.typeOf('p')).toBe(PLACE);
    expect(index.typeOf('nobody')).toBeUndefined();
  });

  it('is built once for each pair of lists', () => {
    expect(buildConnectivityIndex(nodes, edges)).toBe(index);
    expect(buildConnectivityIndex([...nodes], edges)).not.toBe(index);
    expect(buildConnectivityIndex(nodes, [...edges])).not.toBe(index);
  });
});
