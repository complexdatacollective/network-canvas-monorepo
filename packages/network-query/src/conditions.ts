import type {
  Condition,
  ConditionRule,
  DynamicValueRole,
  EdgeCountRule,
  Functions,
} from '@codaco/protocol-validation';
import { isEdgeCountRule } from '@codaco/protocol-validation/label-reading';
import {
  entityAttributesProperty,
  readOwnProperty,
} from '@codaco/shared-consts';

import { EMPTY_CONNECTIVITY } from './connectivity.ts';
import { functionReads } from './functions.ts';
import predicate from './predicate.ts';
import type { DynamicValueReading, LogicSources } from './sources.ts';

const compareCount = (
  rule: EdgeCountRule,
  own: number,
  extremes: () => Readonly<{ min: number; max: number }>,
): boolean => {
  const { count, value = 0 } = rule.options;
  switch (count) {
    case 'EXACTLY':
      return own === value;
    case 'NOT':
      return own !== value;
    case 'GREATER_THAN':
      return own > value;
    case 'GREATER_THAN_OR_EQUAL':
      return own >= value;
    case 'LESS_THAN':
      return own < value;
    case 'LESS_THAN_OR_EQUAL':
      return own <= value;
    // A node has the most, or the fewest, only where the nodes of its type
    // differ: when each has as many edges as the next, none stands out.
    case 'MOST': {
      const { min, max } = extremes();
      return min !== max && own === max;
    }
    case 'FEWEST': {
      const { min, max } = extremes();
      return min !== max && own === min;
    }
    default: {
      const unhandled: never = count;
      throw new Error('Unhandled edge count comparison', { cause: unhandled });
    }
  }
};

/**
 * Whether a function's result matches a rule's comparison: "has an answer"
 * and "has no answer" by whether it is missing (an encrypted answer is one,
 * even before it is decrypted), and any other comparison as `predicate`
 * makes it, with a missing result compared as no value.
 */
const resultMatches = (
  result: DynamicValueReading,
  operator: string,
  other: unknown,
): boolean => {
  if (operator === 'EXISTS') return !result.missing;
  if (operator === 'NOT_EXISTS') return result.missing;
  return predicate(operator)({
    value: result.missing ? undefined : result.value,
    other,
  });
};

const ruleHolds = (
  rule: ConditionRule,
  about: DynamicValueRole | undefined,
  sources: LogicSources,
  functionResult: (functionId: string) => DynamicValueReading,
): boolean => {
  // A function says itself which node it is read on.
  if (rule.type === 'function') {
    return resultMatches(
      functionResult(rule.options.function),
      rule.options.operator,
      rule.options.value,
    );
  }
  if (rule.type === 'participant') {
    // A node on screen is the participant only where the interview says so
    // (the Family Pedigree's person form): everywhere else it is someone
    // else. An edge, or a role with nothing on screen, is neither.
    return (
      about !== undefined &&
      about !== 'edge' &&
      sources.attributes[about] !== undefined &&
      (sources.participants?.[about] ?? false) === rule.options.is
    );
  }
  const connectivity = sources.connectivity ?? EMPTY_CONNECTIVITY;
  if (rule.type === 'ego') {
    if (isEdgeCountRule(rule) || !('attribute' in rule.options)) return false;
    const ego = sources.attributes.ego;
    return predicate(rule.options.operator)({
      value:
        ego === undefined
          ? undefined
          : readOwnProperty(ego, rule.options.attribute),
      other: rule.options.value,
    });
  }
  if (about === undefined) return false;
  const attributes = sources.attributes[about];
  // Nothing of this role is on screen, so nothing is true of it.
  if (attributes === undefined) return false;
  const id = sources.entityIds?.[about];

  if (isEdgeCountRule(rule)) {
    if (about === 'edge') return false;
    const edgeType = rule.options.type;
    // A node not saved yet has no edges.
    const own = id === undefined ? 0 : connectivity.degree(id, edgeType);
    return compareCount(rule, own, () => {
      // On a stage of several node types the node is compared with the
      // nodes of its own type.
      const nodeType =
        (id === undefined ? undefined : connectivity.typeOf(id)) ??
        sources.nodeType;
      return nodeType === undefined
        ? { min: 0, max: 0 }
        : connectivity.extremes(nodeType, edgeType);
    });
  }

  const { options } = rule;
  const attribute =
    'attribute' in options && options.attribute ? options.attribute : undefined;
  const matches = predicate(options.operator);

  if (rule.type === 'node') {
    // The node is of the type the rule names: the protocol's validation
    // holds a node rule to the type its text is shown with.
    if (about === 'edge') return false;
    if (attribute === undefined) return options.operator === 'EXISTS';
    return matches({
      value: readOwnProperty(attributes, attribute),
      other: options.value,
    });
  }

  // An edge rule about the edge a form describes compares that edge.
  if (about === 'edge') {
    if (attribute === undefined) return options.operator === 'EXISTS';
    return matches({
      value: readOwnProperty(attributes, attribute),
      other: options.value,
    });
  }
  // About a node, it asks of the edges that join the node to others.
  if (attribute === undefined) {
    const has = id !== undefined && connectivity.degree(id, options.type) > 0;
    return options.operator === 'EXISTS' ? has : !has;
  }
  return (
    id !== undefined &&
    connectivity.edgesOf(id).some(
      (edge) =>
        edge.type === options.type &&
        matches({
          value: readOwnProperty(edge[entityAttributesProperty], attribute),
          other: options.value,
        }),
    )
  );
};

/**
 * Whether `condition` is met by what its text is shown with, reading the
 * result of a function that a rule compares with `functionResult`. Each
 * comparison is the one skip logic and filters make (`predicate`). Read
 * through `conditionHolds`, which reads functions as logic does.
 */
export const conditionHoldsWith = (
  condition: Condition,
  sources: LogicSources,
  functionResult: (functionId: string) => DynamicValueReading,
): boolean => {
  const holds = (rule: ConditionRule) =>
    ruleHolds(rule, condition.about, sources, functionResult);
  return condition.join === 'AND'
    ? condition.rules.every(holds)
    : condition.rules.some(holds);
};

/** What a condition reads of the network besides its own entity's answers. */
export type ConditionReads = Readonly<{
  /** Whether it asks about edges. */
  edges: boolean;
  /** Whether it reads a node's position among the nodes of its type. */
  nodeOrder: boolean;
  /** Whether it reads how many nodes of a type there are. */
  counts: boolean;
}>;

/**
 * What `condition` reads of the network: the edges its edge rules ask about,
 * and the node order and counts that the functions its function rules
 * compare read (`functionReads`), through `functions`, its owner's. Without
 * `functions`, a function rule is taken to read both.
 */
export const conditionReads = (
  condition: Condition,
  functions?: Functions,
): ConditionReads => {
  let nodeOrder = false;
  let counts = false;
  for (const rule of condition.rules) {
    if (rule.type !== 'function') continue;
    const reads =
      functions === undefined
        ? { nodeOrder: true, counts: true }
        : functionReads(rule.options.function, functions);
    nodeOrder ||= reads.nodeOrder;
    counts ||= reads.counts;
  }
  return {
    edges:
      condition.about !== 'edge' &&
      condition.rules.some((rule) => rule.type === 'edge'),
    nodeOrder,
    counts,
  };
};

/**
 * Whether a condition reads the network (`conditionReads`): its edges, or
 * the order or number of its nodes.
 */
export const conditionReadsNetwork = (condition: Condition): boolean => {
  const { edges, nodeOrder, counts } = conditionReads(condition);
  return edges || nodeOrder || counts;
};
