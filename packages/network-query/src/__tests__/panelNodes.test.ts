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
import { readsOf } from './helpers';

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

const noAnswers: NcEgo = {
  [entityPrimaryKeyProperty]: 'ego',
  [entityAttributesProperty]: {},
};

const listed = (
  network: { nodes: NcNode[]; edges: NcEdge[]; ego?: NcEgo },
  promptId: string | null,
  panelFilter?: Filter,
) =>
  ids(
    networkPanelNodes(
      network,
      promptId,
      panelFilter,
      readsOf({ ego: noAnswers, ...network }),
    ),
  );

const ids = (people: readonly NcNode[]) =>
  people.map((node) => node[entityPrimaryKeyProperty]);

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
    expect(listed({ nodes, edges }, 'p1')).toEqual(['b', 'c']);
  });

  it('lists everyone where there is no prompt', () => {
    expect(listed({ nodes, edges }, null)).toEqual(['a', 'b', 'c']);
  });

  it('keeps only the people whom the filter keeps', () => {
    expect(listed({ nodes, edges }, 'p1', onlyClose)).toEqual(['b']);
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

    expect(listed({ nodes, edges }, 'p1', withFriend)).toEqual(['b', 'c']);
    expect(listed({ nodes, edges: [] }, 'p1', withFriend)).toEqual([]);
    // Only the edges that the panel is given, not every edge of the interview.
    expect(
      networkPanelNodes(
        { nodes, edges: [] },
        'p1',
        withFriend,
        readsOf({ nodes, edges, ego: noAnswers }),
      ),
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

    expect(listed({ nodes, edges, ego: ego(true) }, 'p1', consented)).toEqual([
      'b',
      'c',
    ]);
    expect(listed({ nodes, edges, ego: ego(false) }, 'p1', consented)).toEqual(
      [],
    );
    expect(listed({ nodes, edges }, 'p1', consented)).toEqual([]);
  });
});
