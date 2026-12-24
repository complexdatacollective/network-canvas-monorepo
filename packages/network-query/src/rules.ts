import type { EntityFilterRule, FilterRule } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcEgo,
  type NcNetwork,
  type NcNode,
} from '@codaco/shared-consts';

import predicate, { operators } from './predicate.ts';

const singleEdgeRule =
  (options: EntityFilterRule['options']) => (node: NcNode, edges: NcEdge[]) => {
    const { type, operator, value: other } = options;
    const attribute = 'attribute' in options ? options.attribute : undefined;

    const nodeEdges = edges.filter(
      (edge) =>
        edge.from === node[entityPrimaryKeyProperty] ||
        edge.to === node[entityPrimaryKeyProperty],
    );

    const nodeHasEdgeOfType = nodeEdges.some((edge) => edge.type === type);

    if (!attribute) {
      // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check
      switch (operator) {
        case 'EXISTS':
          return nodeHasEdgeOfType;
        default:
          return !nodeHasEdgeOfType;
      }
    }

    const nodeHasEdgeWithAttribute =
      nodeHasEdgeOfType &&
      nodeEdges.some(
        (edge) =>
          edge.type === type &&
          predicate(operator)({
            value: edge[entityAttributesProperty][attribute],
            other,
          }),
      );

    return nodeHasEdgeWithAttribute;
  };

export type SingleEdgeRule = typeof singleEdgeRule;

const singleNodeRule =
  (options: EntityFilterRule['options']) => (node: NcNode) => {
    const { type, operator, value: other } = options;
    const attribute = 'attribute' in options ? options.attribute : undefined;

    if (!attribute) {
      // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check
      switch (operator) {
        case operators.EXISTS:
          return node.type === type;
        default:
          return node.type !== type;
      }
    }

    return (
      node.type === type &&
      predicate(operator)({
        value: node[entityAttributesProperty][attribute],
        other,
      })
    );
  };

type SingleNodeRule = typeof singleNodeRule;

// Reduce edges to any that match the rule
// Filter nodes by the resulting edges
const edgeRule =
  (options: EntityFilterRule['options']) =>
  (nodes: NcNetwork['nodes'], edges: NcNetwork['edges']) => {
    const { operator, type, value: other } = options;
    const attribute = 'attribute' in options ? options.attribute : undefined;

    let filteredEdges;
    // If there is no attribute, we just care about filtering by type
    if (!attribute) {
      // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check
      switch (operator) {
        case operators.EXISTS:
          filteredEdges = edges.filter((edge) => edge.type === type);
          break;
        default:
          filteredEdges = edges.filter((edge) => edge.type !== type);
      }
    } else {
      // If there is an attribute we check that, too.
      filteredEdges = edges.filter(
        (edge) =>
          edge.type === type &&
          predicate(operator)({
            value: edge[entityAttributesProperty][attribute],
            other,
          }),
      );
    }

    const edgeMap = filteredEdges.flatMap((edge) => [edge.from, edge.to]);

    const filteredNodes = nodes.filter((node) =>
      edgeMap.includes(node[entityPrimaryKeyProperty]),
    );

    return {
      nodes: filteredNodes,
      edges: filteredEdges,
    };
  };

type EdgeRule = typeof edgeRule;

/**
 * Creates an alter rule, which can be called with `rule(node)`
 *
 * @param {Object} options Rule configuration
 * @param {string} options.type Which type of node we are interested in
 * @param {string} options.attribute Which node attribute to assess
 * @param {string} options.operator What predicate to apply to the attribute
 * @param {string} options.value Value to compare the node attribute with
 *
 * Usage:
 * ```
 * // Check node is of type
 * const rule = nodeRule({ type: 'person', operator: operators.EXISTS });
 * const result = rule(node); // returns boolean
 * ```
 * ```
 * // Check node is of type and has attribute that matches the expression
 * const rule = nodeRule({
 *   type: 'person',
 *   operator: operators.EXISTS,
 *   attribute:'age',
 *   operator: 'GREATER_THAN',
 *   value: 20
 * });
 * const result = rule(node); // returns boolean
 * ```
 */
const nodeRule =
  (options: EntityFilterRule['options']) =>
  (nodes: NcNetwork['nodes'] = [], edges: NcNetwork['edges'] = []) => {
    const { operator, type, value: other } = options;
    const attribute = 'attribute' in options ? options.attribute : undefined;

    let filteredNodes: NcNode[] = [];
    // If there is no attribute, we just care about filtering by type
    if (!attribute) {
      // eslint-disable-next-line @typescript-eslint/switch-exhaustiveness-check
      switch (operator) {
        case operators.EXISTS:
          filteredNodes = nodes.filter((node) => node.type === type!);
          break;
        default:
          filteredNodes = nodes.filter((node) => node.type !== type);
      }
    } else {
      // If there is an attribute we check that, too.
      filteredNodes = nodes.filter(
        (node) =>
          node.type === type &&
          predicate(operator)({
            value: node[entityAttributesProperty][attribute],
            other,
          }),
      );
    }

    const nodeIds = filteredNodes.map((node) => node[entityPrimaryKeyProperty]);

    const filteredEdges = edges.filter(
      (edge) => nodeIds.includes(edge.from) && nodeIds.includes(edge.to),
    );

    return {
      nodes: filteredNodes,
      edges: filteredEdges,
    };
  };

type NodeRule = typeof nodeRule;

/**
 * Creates an ego rule, which can be called with `rule(ego)`
 *
 * @param {Object} options Rule configuration
 * @param {string} options.attribute Which ego attribute to assess
 * @param {string} options.operator What predicate to apply to the attribute
 * @param {string} options.value Value to compare the ego attribute with
 */
const egoRule = (options: EntityFilterRule['options']) => (ego: NcEgo) => {
  const { operator, value: other } = options;
  const attribute = 'attribute' in options ? options.attribute : undefined;

  return predicate(operator)({
    value: ego[entityAttributesProperty][attribute!],
    other,
  });
};

export type EgoRule = typeof egoRule;

// Runner types: what the factory functions return when called with options.
// createRule calls f(options) and attaches .type/.options metadata via mutation,
// so these callable-with-metadata types describe the actual runtime shape.
type NetworkRuleResult = { nodes: NcNode[]; edges: NcEdge[] };

export type NetworkRuleRunner = ((
  nodes: NcNetwork['nodes'],
  edges: NcNetwork['edges'],
) => NetworkRuleResult) & {
  type: 'node' | 'edge';
  options: EntityFilterRule['options'];
};

type EgoRuleRunner = ((ego: NcEgo) => boolean) & {
  type: 'ego';
  options: EntityFilterRule['options'];
};

type SingleNodeRuleRunner = ((node: NcNode) => boolean) & {
  type: 'node';
  options: EntityFilterRule['options'];
};

type SingleEdgeRuleRunner = ((node: NcNode, edges: NcEdge[]) => boolean) & {
  type: 'edge';
  options: EntityFilterRule['options'];
};

export type FilterRuleRunner = NetworkRuleRunner | EgoRuleRunner;
type SingleRuleRunner =
  | SingleNodeRuleRunner
  | SingleEdgeRuleRunner
  | EgoRuleRunner;

// Backward-compat alias used by query.ts
export type RuleFunctionWithMetadata = FilterRuleRunner | SingleRuleRunner;

type RuleFunction =
  | EgoRule
  | NodeRule
  | EdgeRule
  | SingleNodeRule
  | SingleEdgeRule;

const createRule = (
  type: EntityFilterRule['type'],
  options: EntityFilterRule['options'],
  f: RuleFunction,
): RuleFunctionWithMetadata => {
  // Mutation-based approach: f(options) returns a runner function, then we
  // attach .type and .options. This requires an assertion because TypeScript
  // cannot track property additions to function objects.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `.type` and `.options` are attached on the next two lines
  const rule = f(options) as unknown as RuleFunctionWithMetadata;
  rule.type = type;
  rule.options = options;
  return rule;
};

/** The rule, refusing the kinds of rule that filters cannot test yet. */
const entityRule = (rule: FilterRule): EntityFilterRule => {
  if (rule.type === 'interview' || rule.type === 'function') {
    throw new Error(`A filter cannot test a rule of the type "${rule.type}"`);
  }
  return rule;
};

/**
 * Creates a configured rule function based on the ruleConfig
 *
 * @param {Object} ruleConfig
 * @param {string} ruleConfig.type Which type of rule we need
 * @param {Object} ruleConfig.options Configuration object for specific rule type
 *
 * Usage:
 * ```
 * const rule = getRule({ type: alter, options: { type: 'person', operator: operators.EXISTS } });
 * const result = rule(node, edges); // returns boolean
 * ```
 */
export const getRuleFunction = (rule: FilterRule): FilterRuleRunner => {
  const { type, options } = entityRule(rule);
  // The node, edge and ego factories all return a filter runner, but
  // `createRule` returns the union with the single-entity runners.
  switch (type) {
    case 'node':
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- nodeRule returns a filter runner
      return createRule('node', options, nodeRule) as FilterRuleRunner;
    case 'edge':
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- edgeRule returns a filter runner
      return createRule('edge', options, edgeRule) as FilterRuleRunner;
    case 'ego':
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- egoRule returns a filter runner
      return createRule('ego', options, egoRule) as FilterRuleRunner;
    default: {
      const unhandled: never = type;
      throw new Error('Unhandled filter rule type', { cause: unhandled });
    }
  }
};

// As above, but for rules matching single array or edge
export const getSingleRuleFunction = (
  rule: FilterRule,
): RuleFunctionWithMetadata => {
  const { type, options } = entityRule(rule);
  switch (type) {
    case 'node':
      return createRule('node', options, singleNodeRule);
    case 'edge':
      return createRule('edge', options, singleEdgeRule);
    case 'ego':
      return createRule('ego', options, egoRule);
    default: {
      const unhandled: never = type;
      throw new Error('Unhandled filter rule type', { cause: unhandled });
    }
  }
};
