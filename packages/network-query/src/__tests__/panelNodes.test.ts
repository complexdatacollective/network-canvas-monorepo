import { describe, expect, it } from 'vitest';

import type { Filter } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcEgo,
  type NcNode,
} from '@codaco/shared-consts';

import { networkPanelNodes } from '../panelNodes';
import { operators } from '../predicate';

const person = (
  id: string,
  attributes: Record<string, boolean>,
  promptIDs: string[] = [],
): NcNode => ({
  [entityPrimaryKeyProperty]: id,
  type: 'person',
  promptIDs,
  [entityAttributesProperty]: attributes,
});

const edge = (from: string, to: string): NcEdge => ({
  [entityPrimaryKeyProperty]: `${from}-${to}`,
  type: 'friend',
  from,
  to,
  [entityAttributesProperty]: {},
});

const ego = (consent: boolean): NcEgo => ({
  [entityPrimaryKeyProperty]: 'ego',
  [entityAttributesProperty]: { consent },
});

const nodes = [
  person('a', { close: true }, ['p1']),
  person('b', { close: true }),
  person('c', { close: false }, ['p2']),
];
const edges = [edge('b', 'c')];

const ids = (listed: readonly NcNode[]) =>
  listed.map((node) => node[entityPrimaryKeyProperty]);

const onlyClose: Filter = {
  rules: [
    {
      id: 'close',
      type: 'node',
      options: {
        type: 'person',
        attribute: 'close',
        operator: operators.EXACTLY,
        value: true,
      },
    },
  ],
} as Filter;

describe('networkPanelNodes', () => {
  it('lists the people who are not on the prompt', () => {
    expect(
      ids(networkPanelNodes({ nodes, edges, ego: null }, 'p1', undefined)),
    ).toEqual(['b', 'c']);
  });

  it('lists everyone where there is no prompt', () => {
    expect(
      ids(networkPanelNodes({ nodes, edges, ego: null }, null, undefined)),
    ).toEqual(['a', 'b', 'c']);
  });

  it('keeps only the people whom the filter keeps', () => {
    expect(
      ids(networkPanelNodes({ nodes, edges, ego: null }, 'p1', onlyClose)),
    ).toEqual(['b']);
  });

  it('reads the network’s edges', () => {
    const withFriend = {
      rules: [
        {
          id: 'friend',
          type: 'edge',
          options: { type: 'friend', operator: operators.EXISTS },
        },
      ],
    } as Filter;

    expect(
      ids(networkPanelNodes({ nodes, edges, ego: null }, 'p1', withFriend)),
    ).toEqual(['b', 'c']);
    expect(
      ids(networkPanelNodes({ nodes, edges: [], ego: null }, 'p1', withFriend)),
    ).toEqual([]);
  });

  it('reads the participant', () => {
    const consented = {
      rules: [
        {
          id: 'consent',
          type: 'ego',
          options: {
            attribute: 'consent',
            operator: operators.EXACTLY,
            value: true,
          },
        },
      ],
    } as Filter;

    expect(
      ids(networkPanelNodes({ nodes, edges, ego: ego(true) }, 'p1', consented)),
    ).toEqual(['b', 'c']);
    expect(
      ids(
        networkPanelNodes({ nodes, edges, ego: ego(false) }, 'p1', consented),
      ),
    ).toEqual([]);
    expect(
      ids(networkPanelNodes({ nodes, edges, ego: null }, 'p1', consented)),
    ).toEqual([]);
  });
});
