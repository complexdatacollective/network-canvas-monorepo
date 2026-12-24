import type {
  Condition,
  ConditionRule,
  EdgeCountRule,
  ParsedDynamicValuePath,
  ValuesCodebook,
} from '@codaco/protocol-validation';
import {
  isEdgeCountRule,
  resolveRuleAttribute,
} from '@codaco/protocol-validation/label-reading';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  readOwnProperty,
} from '@codaco/shared-consts';

import { EMPTY_CONNECTIVITY } from './connectivity.ts';
import predicate from './predicate.ts';
import type { DynamicValueReading, LogicSources } from './sources.ts';

/** Reads the value that a path names in `sources`. */
export type ReadPath = (
  path: ParsedDynamicValuePath,
  sources: LogicSources,
) => DynamicValueReading;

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
 * Whether a value that is worked out (a function's result or a dynamic
 * attribute) matches a rule's comparison: "has an answer" and "has no answer"
 * by whether it is missing (an encrypted answer is one, even before it is
 * decrypted), and any other comparison as `predicate` makes it, with a missing
 * value compared as no value. Conditions, filters and skip logic all compare
 * such a value here.
 */
export const resultMatches = (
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

/**
 * The sources of a rule about a dynamic attribute of `edge`, which joins the
 * node that a condition is about to another: that edge alone, in the role
 * `edge`. How the host reads the entities on screen says nothing of it.
 */
const sourcesOfJoiningEdge = (
  edge: NcEdge,
  sources: LogicSources,
): LogicSources => ({
  ...sources,
  attributes: { edge: edge[entityAttributesProperty] },
  entityIds: { edge: edge[entityPrimaryKeyProperty] },
  types: { edge: edge.type },
  readAttribute: undefined,
});

/** Whether the attribute that a rule names is a dynamic attribute. */
export const namesDynamicAttribute = (
  rule: Parameters<typeof resolveRuleAttribute>[1],
  codebook: ValuesCodebook | undefined,
): boolean =>
  codebook !== undefined &&
  resolveRuleAttribute(codebook, rule)?.kind === 'dynamicAttribute';

const ruleHolds = (
  rule: ConditionRule,
  about: Condition['about'],
  sources: LogicSources,
  read: ReadPath,
): boolean => {
  /** Compares a value that is worked out, read in `where`. */
  const valueMatches = (
    path: ParsedDynamicValuePath,
    { operator, value }: Readonly<{ operator: string; value?: unknown }>,
    where: LogicSources = sources,
  ): boolean => resultMatches(read(path, where), operator, value);

  // A function says itself which node it is read on.
  if (rule.type === 'function') {
    return valueMatches(
      { kind: 'function', id: rule.options.function },
      rule.options,
    );
  }
  if (rule.type === 'interview') {
    return valueMatches(
      { kind: 'interviewDynamicAttribute', id: rule.options.attribute },
      rule.options,
    );
  }
  const connectivity = sources.connectivity ?? EMPTY_CONNECTIVITY;
  if (rule.type === 'ego') {
    if (isEdgeCountRule(rule) || !('attribute' in rule.options)) return false;
    if (namesDynamicAttribute(rule, sources.codebook)) {
      return valueMatches(
        { kind: 'dynamicAttribute', role: 'ego', id: rule.options.attribute },
        rule.options,
      );
    }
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

  if (
    attribute !== undefined &&
    namesDynamicAttribute(rule, sources.codebook)
  ) {
    // About a node, an edge rule asks of the edges that join it to others.
    if (rule.type === 'edge' && about !== 'edge') {
      return (
        id !== undefined &&
        connectivity
          .edgesOf(id)
          .some(
            (edge) =>
              edge.type === options.type &&
              valueMatches(
                { kind: 'dynamicAttribute', role: 'edge', id: attribute },
                options,
                sourcesOfJoiningEdge(edge, sources),
              ),
          )
      );
    }
    return (
      (rule.type === 'edge') === (about === 'edge') &&
      valueMatches(
        { kind: 'dynamicAttribute', role: about, id: attribute },
        options,
      )
    );
  }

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
 * Whether `condition` is met by what its text is shown with, reading each
 * function and dynamic attribute that a rule compares with `read`. Each
 * comparison is the one skip logic and filters make (`predicate`). Read
 * through `conditionHolds`, which reads values as logic does.
 */
export const conditionHoldsWith = (
  condition: Condition,
  sources: LogicSources,
  read: ReadPath,
): boolean => {
  const holds = (rule: ConditionRule) =>
    ruleHolds(rule, condition.about, sources, read);
  return condition.join === 'AND'
    ? condition.rules.every(holds)
    : condition.rules.some(holds);
};
