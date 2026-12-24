import type { EntityFilterRule, FilterRule } from '@codaco/protocol-validation';
import {
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { functionSubject } from './functions.ts';
import type { RuleReads } from './interviewReads.ts';
import { attributeMatcher, functionMatches } from './ruleValues.ts';

/**
 * Whether a node matches a rule about a node: it is of the type that the rule
 * names (or is not, for "does not exist"), and where the rule names an
 * attribute, the node's matches.
 */
const nodeMatcher = (
  rule: EntityFilterRule,
  reads: RuleReads,
): ((node: NcNode) => boolean) => {
  const { type, operator } = rule.options;
  const matches = attributeMatcher(rule, reads);
  if (matches === undefined) {
    return (node) => (node.type === type) === (operator === 'EXISTS');
  }
  return (node) => node.type === type && matches({ entity: 'node', node });
};

/** As `nodeMatcher`, for an edge and a rule about an edge. */
const edgeMatcher = (
  rule: EntityFilterRule,
  reads: RuleReads,
): ((edge: NcEdge) => boolean) => {
  const { type, operator } = rule.options;
  const matches = attributeMatcher(rule, reads);
  if (matches === undefined) {
    return (edge) => (edge.type === type) === (operator === 'EXISTS');
  }
  return (edge) => edge.type === type && matches({ entity: 'edge', edge });
};

/**
 * Whether the interview matches a rule that is about no one node or edge: a
 * rule about the participant or the interview, or one about a function that
 * reads no node and no edge.
 */
const wholeMatcher = (rule: FilterRule, reads: RuleReads): (() => boolean) => {
  if (rule.type === 'function') {
    return () => functionMatches(rule, { entity: 'interview' }, reads);
  }
  const entity = rule.type === 'interview' ? 'interview' : 'ego';
  const matches = attributeMatcher(rule, reads);
  // Validation refuses a rule about the participant that names no attribute.
  return () => matches !== undefined && matches({ entity });
};

type FilteredEntities = Readonly<{ nodes: NcNode[]; edges: NcEdge[] }>;

/**
 * A rule of a filter, by what it asks. One about nodes, or about edges, keeps
 * what matches it. One about neither keeps or drops the whole network, because
 * it matches for every node and edge or for none.
 */
export type FilterRuleRunner =
  | Readonly<{
      asks: 'node' | 'edge';
      run: (nodes: NcNode[], edges: NcEdge[]) => FilteredEntities;
    }>
  | Readonly<{ asks: 'whole'; holds: () => boolean }>;

/** Keeps the nodes that match, and the edges between them. */
const keepNodes = (matches: (node: NcNode) => boolean): FilterRuleRunner => ({
  asks: 'node',
  run: (nodes, edges) => {
    const kept = nodes.filter(matches);
    const ids = new Set(kept.map((node) => node[entityPrimaryKeyProperty]));
    return {
      nodes: kept,
      edges: edges.filter(({ from, to }) => ids.has(from) && ids.has(to)),
    };
  },
});

/** Keeps the edges that match, and the nodes that they join. */
const keepEdges = (matches: (edge: NcEdge) => boolean): FilterRuleRunner => ({
  asks: 'edge',
  run: (nodes, edges) => {
    const kept = edges.filter(matches);
    const ends = new Set(kept.flatMap(({ from, to }) => [from, to]));
    return {
      nodes: nodes.filter((node) => ends.has(node[entityPrimaryKeyProperty])),
      edges: kept,
    };
  },
});

/** How a filter applies `rule`. */
export const getRuleFunction = (
  rule: FilterRule,
  reads: RuleReads,
): FilterRuleRunner => {
  switch (rule.type) {
    case 'node':
      return keepNodes(nodeMatcher(rule, reads));
    case 'edge':
      return keepEdges(edgeMatcher(rule, reads));
    case 'ego':
    case 'interview':
      return { asks: 'whole', holds: wholeMatcher(rule, reads) };
    // What a function reads says what it is asked of: a node, or an edge, of
    // any type, or the whole network once.
    case 'function': {
      const asks = functionSubject(
        rule.options.function,
        reads.functions ?? {},
      );
      if (asks === 'node') {
        return keepNodes((node) =>
          functionMatches(rule, { entity: 'node', node }, reads),
        );
      }
      if (asks === 'edge') {
        return keepEdges((edge) =>
          functionMatches(rule, { entity: 'edge', edge }, reads),
        );
      }
      return { asks, holds: wholeMatcher(rule, reads) };
    }
    default: {
      const unhandled: never = rule;
      throw new Error('Unhandled filter rule type', { cause: unhandled });
    }
  }
};

/**
 * A rule of skip logic, by what it asks:
 * - `node`, whether a node matches it;
 * - `edge`, whether an edge that joins the node matches it;
 * - `absent`, whether the network has no node or edge of a type, which every
 *   node must confirm;
 * - `whole`, whether the interview matches it, which is asked once.
 */
export type SingleRuleRunner =
  | Readonly<{
      asks: 'node' | 'edge' | 'absent';
      holds: (node: NcNode) => boolean;
    }>
  | Readonly<{ asks: 'whole'; holds: () => boolean }>;

/** How skip logic asks `rule`. */
export const getSingleRuleFunction = (
  rule: FilterRule,
  reads: RuleReads,
): SingleRuleRunner => {
  // Only a rule about a node or an edge asks whether a type is absent: "has no
  // answer" about a function names no attribute either, but asks for its value.
  if (rule.type !== 'node' && rule.type !== 'edge') {
    return { asks: 'whole', holds: wholeMatcher(rule, reads) };
  }
  const { options } = rule;
  const asksAbsence =
    options.operator === 'NOT_EXISTS' &&
    !('attribute' in options && options.attribute);
  if (rule.type === 'node') {
    return {
      asks: asksAbsence ? 'absent' : 'node',
      holds: nodeMatcher(rule, reads),
    };
  }
  const edgesOf = (node: NcNode) =>
    reads.interview.connectivity.edgesOf(node[entityPrimaryKeyProperty]);
  if (asksAbsence) {
    return {
      asks: 'absent',
      holds: (node) =>
        edgesOf(node).every((edge) => edge.type !== options.type),
    };
  }
  const matches = edgeMatcher(rule, reads);
  return { asks: 'edge', holds: (node) => edgesOf(node).some(matches) };
};
