import { type Filter } from '@codaco/protocol-validation';
import {
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNetwork,
  type NcNode,
} from '@codaco/shared-consts';

import type { RuleReads } from './interviewReads.ts';
import { getRuleFunction } from './rules.ts';

type NetworkRuleResult = { nodes: NcNode[]; edges: NcEdge[] };

// remove orphaned edges
const trimEdges = (network: NcNetwork): NcNetwork => {
  const uids = new Set(
    network.nodes.map((node) => node[entityPrimaryKeyProperty]),
  );

  const edges = network.edges.filter(
    ({ from, to }) => uids.has(from) && uids.has(to),
  );

  return {
    ...network,
    edges,
  };
};

/**
 * Returns a method which can filter the network.
 * The returned method takes a network object and returns a network object.
 * That network may be a part of the interview's (the people that a side panel
 * can list), so what a rule compares is read from `reads`, the whole interview
 * with the functions of the stage: the participant's answers, and each dynamic
 * attribute and function, which can count nodes that are not in `network`.
 *
 * Example usage:
 *
 * ```
 * const config = {
 *   rules: [
 *     {
 *       type: 'node',
 *       options: { type: 'person', attribute: 'name', operator: 'EXACTLY', value: 'Bill'},
 *     },
 *     {
 *       type: 'edge',
 *       options: { type: 'friend', operator: 'EXISTS' },
 *     },
 *   ],
 *   join: 'AND',
 * };
 *
 * const filter = getFilter(config, { interview, functions });
 * const result = filter(network);
 * ```
 *
 * A rule about a function that reads a node keeps the nodes that match, of any
 * type, as a rule about a node does; one that reads an edge keeps edges. A rule
 * about the participant or the interview, or about a function that reads no
 * node and no edge, keeps or drops the whole network, because it is about no
 * one node or edge: under AND, the network is empty unless every such rule
 * matches; under OR, the whole network is kept when any of them matches.
 */
const filter = (
  { rules, join = 'OR' }: Filter,
  reads: RuleReads,
): ((network: NcNetwork) => NcNetwork) => {
  const ruleRunners = rules.map((rule) => getRuleFunction(rule, reads));
  const networkRunners = ruleRunners.filter((rule) => rule.asks !== 'whole');
  const wholeRunners = ruleRunners.filter((rule) => rule.asks === 'whole');

  return (network: NcNetwork): NcNetwork => {
    const wholeMatches = wholeRunners.map((rule) => rule.holds());

    // AND === feed result of previous rule into next rule
    if (join === 'AND') {
      if (wholeMatches.includes(false)) {
        return { ...network, nodes: [], edges: [] };
      }
      const result = networkRunners.reduce<NetworkRuleResult>(
        (acc, rule) => rule.run(acc.nodes, acc.edges),
        { nodes: network.nodes, edges: network.edges },
      );
      return trimEdges({ ...network, ...result });
    }

    /**
     * OR === each rule runs on fresh network, and networks are merged at the end
     *
     * This one is more complicated!
     *
     * Previously, we ran all runners and stored the results in an array. Then we
     * simply reduced the array to a single network object and returned it.
     *
     * This created a bug whereby edges that were between nodes that matched
     * _different_ rules were stripped out, because alter rules were filtering
     * orphaned edges when returning.
     *
     * The solution (below) is to:
     */

    // A rule about the whole network that matches keeps every node and edge,
    // which no other rule can add to.
    if (wholeMatches.includes(true)) return trimEdges(network);

    /**
     * 1. first run all node rules, storing the node IDs that survived.
     */
    const alterRuleNetworks = networkRunners
      .filter((rule) => rule.asks === 'node')
      .map((rule) => rule.run(network.nodes, network.edges));

    const survivingAlterIDs = new Set(
      alterRuleNetworks
        .reduce<NcNode[]>((acc, { nodes }) => [...acc, ...nodes], [])
        .map((node) => node[entityPrimaryKeyProperty]),
    );

    /**
     * 2. filter the network edges by these surviving IDs, and merge
     *   the result back into the node rules result.
     */
    const filteredEdges = network.edges.filter(
      (edge) =>
        survivingAlterIDs.has(edge.from) && survivingAlterIDs.has(edge.to),
    );

    const ruleNetworksWithFilteredEdges = alterRuleNetworks.map((n) => ({
      ...n,
      edges: filteredEdges,
    }));

    /**
     * 3. next, the edge rules can be run as normal. IMPORTANT: the fact we don't
     *   run the edge rules with the filtered node ID list means there are probably
     *   now rule ordering issues. We should probably fix this!
     */
    const edgeRuleNetworks = networkRunners
      .filter((rule) => rule.asks === 'edge')
      .map((rule) => rule.run(network.nodes, network.edges));

    const filteredNetworks = [
      ...ruleNetworksWithFilteredEdges,
      ...edgeRuleNetworks,
    ];

    type AccumulatorState = NetworkRuleResult & {
      nodeIds: Set<string>;
      edgeIds: Set<string>;
    };

    /**
     * 4. The combined alter and edge results are then reduced into a single result
     *   object, which has entity uniqueness forced.
     */
    const results = filteredNetworks.reduce<AccumulatorState>(
      (acc, { nodes, edges }) => {
        const nodeIds = new Set(
          nodes.map((node) => node[entityPrimaryKeyProperty]),
        );
        const edgeIds = new Set(
          edges.map((edge) => edge[entityPrimaryKeyProperty]),
        );

        const newNodes = nodes.filter(
          (node) => !acc.nodeIds.has(node[entityPrimaryKeyProperty]),
        );
        const newEdges = edges.filter(
          (edge) => !acc.edgeIds.has(edge[entityPrimaryKeyProperty]),
        );

        return {
          nodes: [...acc.nodes, ...newNodes],
          edges: [...acc.edges, ...newEdges],
          nodeIds: new Set([...acc.nodeIds, ...nodeIds]),
          edgeIds: new Set([...acc.edgeIds, ...edgeIds]),
        };
      },
      {
        nodes: [],
        edges: [],
        nodeIds: new Set<string>(),
        edgeIds: new Set<string>(),
      },
    );

    /**
     * 5. This object has orphaned edges removed, and is returned.
     */
    return trimEdges({
      ...network,
      nodes: results.nodes,
      edges: results.edges,
    });
  };
};

/**
 * What `networkFilter` keeps of `network` (see `filter`): the network itself
 * where there is no filter.
 */
export const filteredNetwork = (
  network: NcNetwork,
  networkFilter: Filter | null | undefined,
  reads: RuleReads,
): NcNetwork =>
  networkFilter ? filter(networkFilter, reads)(network) : network;

export default filter;
