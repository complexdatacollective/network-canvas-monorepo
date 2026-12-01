import { describe, expect, it } from 'vitest';

import {
  edgeTypeAllowsAnyPair,
  edgeTypeAllowsEndpoints,
  edgeTypeAllowsFocalPair,
  getEligibleOrderedPairs,
  getEndpointRules,
  focalRoleIsAChoice,
  focalTurnsAskAboutSameEdge,
  getListedNodeTypes,
  isDirectedEdgeType,
  oneToManyAsksAboutAnEdgeTwice,
  resolveFocalRole,
  validateNetworkAgainstEndpointRules,
} from '../edgeTypeRules.ts';

const codebook = {
  node: { person: {}, org: {} },
  edge: {
    knows: {},
    worksAt: { endpointRules: [{ sourceType: 'person', targetType: 'org' }] },
    advice: {
      directed: true as const,
      endpointRules: [{ sourceType: 'person', targetType: 'org' }],
    },
    supervises: {
      directed: true as const,
      endpointRules: [{ sourceType: 'person', targetType: 'person' }],
    },
    follows: { directed: true as const },
  },
};

const node = (_uid: string, type: string) => ({ _uid, type });

describe('edge type rules', () => {
  it('an unknown edge type is undirected with no rules', () => {
    expect(isDirectedEdgeType(codebook, 'missing')).toBe(false);
    expect(getEndpointRules(codebook, 'missing')).toBeUndefined();
    expect(edgeTypeAllowsEndpoints(codebook, 'missing', 'person', 'org')).toBe(
      true,
    );
    expect(isDirectedEdgeType({}, 'knows')).toBe(false);
  });

  it('does not read an inherited key as an edge type', () => {
    const inherited: Record<
      string,
      {
        directed?: true;
        endpointRules?: { sourceType: string; targetType: string }[];
      }
    > = Object.create({
      inherited: {
        directed: true,
        endpointRules: [{ sourceType: 'person', targetType: 'person' }],
      },
    });
    const withInherited = { node: codebook.node, edge: inherited };
    expect(isDirectedEdgeType(withInherited, 'inherited')).toBe(false);
    expect(getEndpointRules(withInherited, 'inherited')).toBeUndefined();
  });

  it('reads direction and rules from the codebook', () => {
    expect(isDirectedEdgeType(codebook, 'advice')).toBe(true);
    expect(isDirectedEdgeType(codebook, 'knows')).toBe(false);
    expect(getEndpointRules(codebook, 'advice')).toEqual([
      { sourceType: 'person', targetType: 'org' },
    ]);
    expect(getEndpointRules(codebook, 'knows')).toBeUndefined();
  });

  it('undirected rule accepts both orientations', () => {
    expect(edgeTypeAllowsEndpoints(codebook, 'worksAt', 'person', 'org')).toBe(
      true,
    );
    expect(edgeTypeAllowsEndpoints(codebook, 'worksAt', 'org', 'person')).toBe(
      true,
    );
    expect(
      edgeTypeAllowsEndpoints(codebook, 'worksAt', 'person', 'person'),
    ).toBe(false);
  });

  it('directed rule accepts only source to target', () => {
    expect(edgeTypeAllowsEndpoints(codebook, 'advice', 'person', 'org')).toBe(
      true,
    );
    expect(edgeTypeAllowsEndpoints(codebook, 'advice', 'org', 'person')).toBe(
      false,
    );
  });

  it('same-type rule allows two nodes of that type', () => {
    expect(
      edgeTypeAllowsEndpoints(codebook, 'supervises', 'person', 'person'),
    ).toBe(true);
    expect(
      getEligibleOrderedPairs(codebook, 'supervises', [
        node('a', 'person'),
        node('b', 'person'),
        node('o', 'org'),
      ]).map(([s, t]) => [s._uid, t._uid]),
    ).toEqual([
      ['a', 'b'],
      ['b', 'a'],
    ]);
  });

  it('edgeTypeAllowsAnyPair asks whether some pair of the types is allowed', () => {
    expect(edgeTypeAllowsAnyPair(codebook, 'knows', ['org'])).toBe(true);
    expect(edgeTypeAllowsAnyPair(codebook, 'worksAt', ['org'])).toBe(false);
    expect(edgeTypeAllowsAnyPair(codebook, 'worksAt', ['org', 'person'])).toBe(
      true,
    );
    expect(edgeTypeAllowsAnyPair(codebook, 'advice', ['org', 'person'])).toBe(
      true,
    );
    expect(edgeTypeAllowsAnyPair(codebook, 'supervises', ['person'])).toBe(
      true,
    );
    expect(edgeTypeAllowsAnyPair(codebook, 'supervises', ['org'])).toBe(false);
  });

  it('getEligibleOrderedPairs returns both directions for a directed type and one per pair for an undirected type', () => {
    const nodes = [node('a', 'person'), node('b', 'person'), node('c', 'org')];
    const ids = (edgeType: string) =>
      getEligibleOrderedPairs(codebook, edgeType, nodes).map(([s, t]) => [
        s._uid,
        t._uid,
      ]);

    expect(ids('follows')).toEqual([
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'a'],
      ['b', 'c'],
      ['c', 'a'],
      ['c', 'b'],
    ]);
    expect(ids('knows')).toEqual([
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'c'],
    ]);
    expect(ids('advice')).toEqual([
      ['a', 'c'],
      ['b', 'c'],
    ]);
    // Allowed in the reverse orientation only, but undirected.
    expect(
      getEligibleOrderedPairs(codebook, 'worksAt', [
        node('o', 'org'),
        node('p', 'person'),
      ]).map(([s, t]) => [s._uid, t._uid]),
    ).toEqual([['o', 'p']]);
  });

  it('getEligibleOrderedPairs never pairs a node with itself', () => {
    const one = [node('a', 'person')];
    expect(getEligibleOrderedPairs(codebook, 'follows', one)).toEqual([]);
    expect(getEligibleOrderedPairs(codebook, 'knows', one)).toEqual([]);
    expect(getEligibleOrderedPairs(codebook, 'supervises', one)).toEqual([]);
    // The same node listed twice is still one node.
    const twice = [node('a', 'person'), node('a', 'person')];
    expect(getEligibleOrderedPairs(codebook, 'follows', twice)).toEqual([]);
    expect(getEligibleOrderedPairs(codebook, 'knows', twice)).toEqual([]);
  });
});

describe('validateNetworkAgainstEndpointRules', () => {
  const nodes = [node('p1', 'person'), node('p2', 'person'), node('o1', 'org')];
  const edge = (from: string, to: string, type: string) => ({
    from,
    to,
    type,
  });

  it('validateNetworkAgainstEndpointRules reports self-loop, duplicate under each identity, missing endpoint and disallowed types', () => {
    const edges = [
      edge('p1', 'p1', 'knows'),
      edge('p1', 'p2', 'knows'),
      edge('p2', 'p1', 'knows'),
      edge('p1', 'o1', 'advice'),
      edge('p1', 'o1', 'advice'),
      edge('p1', 'ghost', 'knows'),
      edge('o1', 'p1', 'advice'),
    ];
    expect(
      validateNetworkAgainstEndpointRules({ nodes, edges }, codebook),
    ).toEqual([
      { kind: 'selfLoop', edgeIndex: 0, edgeType: 'knows' },
      {
        kind: 'duplicate',
        edgeIndex: 2,
        edgeType: 'knows',
        duplicateOfIndex: 1,
      },
      {
        kind: 'duplicate',
        edgeIndex: 4,
        edgeType: 'advice',
        duplicateOfIndex: 3,
      },
      {
        kind: 'missingEndpoint',
        edgeIndex: 5,
        edgeType: 'knows',
        end: 'to',
      },
      {
        kind: 'endpointTypesNotAllowed',
        edgeIndex: 6,
        edgeType: 'advice',
        sourceType: 'org',
        targetType: 'person',
      },
    ]);
  });

  it('reversed duplicate is a duplicate only for an undirected type', () => {
    const reversed = (type: string) =>
      validateNetworkAgainstEndpointRules(
        { nodes, edges: [edge('p1', 'p2', type), edge('p2', 'p1', type)] },
        codebook,
      );
    expect(reversed('knows')).toEqual([
      {
        kind: 'duplicate',
        edgeIndex: 1,
        edgeType: 'knows',
        duplicateOfIndex: 0,
      },
    ]);
    expect(reversed('follows')).toEqual([]);
  });

  it('judges no endpoint types when nodes carry no type', () => {
    expect(
      validateNetworkAgainstEndpointRules(
        {
          nodes: [{ _uid: 'o1' }, { _uid: 'p1' }],
          edges: [edge('o1', 'p1', 'advice')],
        },
        codebook,
      ),
    ).toEqual([]);
    // Nor when the node type or the edge type is not in the codebook.
    expect(
      validateNetworkAgainstEndpointRules(
        {
          nodes: [node('o1', 'venue'), node('p1', 'person')],
          edges: [edge('o1', 'p1', 'advice'), edge('p1', 'o1', 'unknown')],
        },
        codebook,
      ),
    ).toEqual([]);
    // A known source with a target whose type is not in the codebook.
    expect(
      validateNetworkAgainstEndpointRules(
        {
          nodes: [node('p1', 'person'), node('v1', 'venue')],
          edges: [edge('p1', 'v1', 'advice')],
        },
        codebook,
      ),
    ).toEqual([]);
  });

  it('judges endpoint types of an edge whose ends resolve although another node carries no _uid', () => {
    expect(
      validateNetworkAgainstEndpointRules(
        {
          nodes: [{ type: 'person' }, node('o1', 'org'), node('p1', 'person')],
          edges: [edge('o1', 'p1', 'advice')],
        },
        codebook,
      ),
    ).toEqual([
      {
        kind: 'endpointTypesNotAllowed',
        edgeIndex: 0,
        edgeType: 'advice',
        sourceType: 'org',
        targetType: 'person',
      },
    ]);
  });

  it('reports a self-loop that is also a duplicate both as self-loops and as a duplicate', () => {
    expect(
      validateNetworkAgainstEndpointRules(
        {
          nodes,
          edges: [edge('p1', 'p1', 'knows'), edge('p1', 'p1', 'knows')],
        },
        codebook,
      ),
    ).toEqual([
      { kind: 'selfLoop', edgeIndex: 0, edgeType: 'knows' },
      { kind: 'selfLoop', edgeIndex: 1, edgeType: 'knows' },
      {
        kind: 'duplicate',
        edgeIndex: 1,
        edgeType: 'knows',
        duplicateOfIndex: 0,
      },
    ]);
  });

  it('reports a self-loop on a missing node as both', () => {
    expect(
      validateNetworkAgainstEndpointRules(
        { nodes, edges: [edge('ghost', 'ghost', 'knows')] },
        codebook,
      ),
    ).toEqual([
      { kind: 'selfLoop', edgeIndex: 0, edgeType: 'knows' },
      { kind: 'missingEndpoint', edgeIndex: 0, edgeType: 'knows', end: 'from' },
      { kind: 'missingEndpoint', edgeIndex: 0, edgeType: 'knows', end: 'to' },
    ]);
  });

  it('reports a missing endpoint only when every node carries _uid', () => {
    expect(
      validateNetworkAgainstEndpointRules(
        {
          nodes: [node('p1', 'person'), { type: 'person' }],
          edges: [
            edge('p1', 'ghost', 'knows'),
            edge('ghost', 'ghost', 'knows'),
          ],
        },
        codebook,
      ),
    ).toEqual([{ kind: 'selfLoop', edgeIndex: 1, edgeType: 'knows' }]);
    expect(
      validateNetworkAgainstEndpointRules(
        {
          nodes: [node('p1', 'person')],
          edges: [edge('ghost', 'p1', 'knows')],
        },
        codebook,
      ),
    ).toEqual([
      { kind: 'missingEndpoint', edgeIndex: 0, edgeType: 'knows', end: 'from' },
    ]);
  });
});

describe('the focal node of a One-to-Many census', () => {
  const types = ['person', 'org'];

  it('ignores the focal role on an undirected type', () => {
    expect(
      edgeTypeAllowsFocalPair(codebook, 'worksAt', 'org', 'person', 'source'),
    ).toBe(true);
    expect(
      edgeTypeAllowsFocalPair(codebook, 'worksAt', 'org', 'person', 'target'),
    ).toBe(true);
  });

  it('puts the focal node at the end its role names on a directed type', () => {
    expect(
      edgeTypeAllowsFocalPair(codebook, 'advice', 'person', 'org', 'source'),
    ).toBe(true);
    expect(
      edgeTypeAllowsFocalPair(codebook, 'advice', 'person', 'org', 'target'),
    ).toBe(false);
    expect(
      edgeTypeAllowsFocalPair(codebook, 'advice', 'org', 'person', 'target'),
    ).toBe(true);
  });

  it('lists the node types a focal type is asked about', () => {
    expect(
      getListedNodeTypes(codebook, 'knows', 'org', types, 'source'),
    ).toEqual(['person', 'org']);
    expect(
      getListedNodeTypes(codebook, 'supervises', 'org', types, 'source'),
    ).toEqual([]);
    expect(
      getListedNodeTypes(codebook, 'advice', 'org', types, 'target'),
    ).toEqual(['person']);
  });

  it('infers the role of each focal type from the edge type rules', () => {
    // advice goes from person to org only: a person is the source of its
    // edges and an org the target, whatever the prompt prefers.
    expect(resolveFocalRole(codebook, 'advice', 'person', types)).toBe(
      'source',
    );
    expect(
      resolveFocalRole(codebook, 'advice', 'person', types, 'target'),
    ).toBe('source');
    expect(resolveFocalRole(codebook, 'advice', 'org', types)).toBe('target');
    expect(focalRoleIsAChoice(codebook, 'advice', 'person', types)).toBe(false);
  });

  it('takes the preferred role when a focal type works in both', () => {
    expect(resolveFocalRole(codebook, 'follows', 'org', types)).toBe('source');
    expect(resolveFocalRole(codebook, 'follows', 'org', types, 'target')).toBe(
      'target',
    );
    expect(focalRoleIsAChoice(codebook, 'follows', 'org', types)).toBe(true);
  });

  it('calls the focal node the source on an undirected type', () => {
    expect(resolveFocalRole(codebook, 'worksAt', 'org', types, 'target')).toBe(
      'source',
    );
    expect(focalRoleIsAChoice(codebook, 'worksAt', 'org', types)).toBe(false);
  });

  it('gives no role to a focal type with nothing to be asked about', () => {
    expect(resolveFocalRole(codebook, 'supervises', 'org', types)).toBe(
      undefined,
    );
    expect(resolveFocalRole(codebook, 'worksAt', 'org', ['org'])).toBe(
      undefined,
    );
  });

  it('asks about the same edge on two turns at opposite ends of a directed type', () => {
    expect(
      focalTurnsAskAboutSameEdge(codebook, 'advice', 'source', 'target'),
    ).toBe(true);
    expect(
      focalTurnsAskAboutSameEdge(codebook, 'supervises', 'source', 'source'),
    ).toBe(false);
    expect(
      focalTurnsAskAboutSameEdge(codebook, 'knows', 'source', 'source'),
    ).toBe(true);
  });

  it('finds the prompts that can ask about an edge twice', () => {
    expect(
      oneToManyAsksAboutAnEdgeTwice(codebook, 'advice', undefined, types),
    ).toBe(true);
    expect(
      oneToManyAsksAboutAnEdgeTwice(codebook, 'advice', ['person'], types),
    ).toBe(false);
    expect(
      oneToManyAsksAboutAnEdgeTwice(codebook, 'supervises', undefined, types),
    ).toBe(false);
    expect(
      oneToManyAsksAboutAnEdgeTwice(codebook, 'worksAt', ['org'], types),
    ).toBe(false);
    expect(
      oneToManyAsksAboutAnEdgeTwice(codebook, 'knows', ['org'], types),
    ).toBe(true);
  });
});
