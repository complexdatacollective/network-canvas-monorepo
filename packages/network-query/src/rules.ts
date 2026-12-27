import type { EntityFilterRule, FilterRule } from '@codaco/protocol-validation';
import { parseDynamicValueName } from '@codaco/protocol-validation/label-reading';
import {
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { functionSubject } from './functions.ts';
import type { RuleReads } from './interviewReads.ts';
import {
  attributeMatcher,
  contextualMatches,
  functionMatches,
  type RuleSubject,
} from './ruleValues.ts';

/** A node or an edge, as what a rule is asked of. */
type EntitySubject = Extract<RuleSubject, { of: unknown }>;

/**
 * Whether a node matches a rule about a node, or an edge a rule about an edge: it
 * is of the type that the rule names (or is not, for "does not exist"), and where
 * the rule names an attribute, the entity's matches.
 */
const entityMatcher = (
  rule: EntityFilterRule,
  reads: RuleReads,
): ((subject: EntitySubject) => boolean) => {
  const { type, operator } = rule.options;
  const matches = attributeMatcher(rule, reads);
  if (matches === undefined) {
    return ({ of }) => (of.type === type) === (operator === 'EXISTS');
  }
  return (subject) => subject.of.type === type && matches(subject);
};

/**
 * Whether the interview matches a rule that is about no one node or edge: a
 * rule about the participant or the interview, one about a function that
 * reads no node and no edge, or one about a contextual attribute of the interview.
 */
const wholeMatcher = (rule: FilterRule, reads: RuleReads): (() => boolean) => {
  if (rule.type === 'function') {
    return () => functionMatches(rule, { entity: 'interview' }, reads);
  }
  if (rule.type === 'contextual') {
    return () => contextualMatches(rule, { entity: 'interview' }, reads);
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
const keepNodes = (
  matches: (subject: EntitySubject) => boolean,
): FilterRuleRunner => ({
  asks: 'node',
  run: (nodes, edges) => {
    const kept = nodes.filter((node) => matches({ entity: 'node', of: node }));
    const ids = new Set(kept.map((node) => node[entityPrimaryKeyProperty]));
    return {
      nodes: kept,
      edges: edges.filter(({ from, to }) => ids.has(from) && ids.has(to)),
    };
  },
});

/** Keeps the edges that match, and the nodes that they join. */
const keepEdges = (
  matches: (subject: EntitySubject) => boolean,
): FilterRuleRunner => ({
  asks: 'edge',
  run: (nodes, edges) => {
    const kept = edges.filter((edge) => matches({ entity: 'edge', of: edge }));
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
      return keepNodes(entityMatcher(rule, reads));
    case 'edge':
      return keepEdges(entityMatcher(rule, reads));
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
      const matches = (subject: EntitySubject) =>
        functionMatches(rule, subject, reads);
      if (asks === 'node') return keepNodes(matches);
      if (asks === 'edge') return keepEdges(matches);
      return { asks, holds: wholeMatcher(rule, reads) };
    }
    // Its name says whether it is about the node that is filtered or about the
    // interview.
    case 'contextual': {
      const named = parseDynamicValueName(rule.options.attribute);
      return named !== undefined && 'role' in named
        ? keepNodes((subject) => contextualMatches(rule, subject, reads))
        : { asks: 'whole', holds: wholeMatcher(rule, reads) };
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
  const matches = entityMatcher(rule, reads);
  if (rule.type === 'node') {
    return {
      asks: asksAbsence ? 'absent' : 'node',
      holds: (node) => matches({ entity: 'node', of: node }),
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
  return {
    asks: 'edge',
    holds: (node) =>
      edgesOf(node).some((edge) => matches({ entity: 'edge', of: edge })),
  };
};
