import type {
  AttributeDynamicValueRole,
  Condition,
  ConditionRule,
  EdgeCountRule,
  FilterRule,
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
 * The sources of a rule about an attribute of `edge`, which joins the node that
 * a condition is about to another: that edge alone, in the role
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

/**
 * How a rule compares the attribute `id` that it names, of the entity in a role
 * of the sources that it is given: the value of a dynamic attribute, or the
 * stored answer. Which of them it names is found once, for however many entities
 * are compared.
 */
const attributeComparison = (
  rule: Exclude<FilterRule, { type: 'function' }>,
  id: string,
  codebook: ValuesCodebook | undefined,
  read: ReadPath,
): ((role: AttributeDynamicValueRole, where: LogicSources) => boolean) => {
  const { operator, value: other } = rule.options;
  if (namesDynamicAttribute(rule, codebook)) {
    return (role, where) =>
      resultMatches(
        read({ kind: 'dynamicAttribute', role, id }, where),
        operator,
        other,
      );
  }
  const matches = predicate(operator);
  return (role, where) =>
    matches({ value: readOwnProperty(where.attributes[role], id), other });
};

const ruleHolds = (
  rule: ConditionRule,
  about: Condition['about'],
  sources: LogicSources,
  read: ReadPath,
): boolean => {
  const { codebook } = sources;
  // A function says itself which node it is read on.
  if (rule.type === 'function') {
    const { function: functionId, operator, value } = rule.options;
    const result = read({ kind: 'function', id: functionId }, sources);
    return resultMatches(result, operator, value);
  }
  if (rule.type === 'interview') {
    const { attribute, operator, value } = rule.options;
    const result = read(
      { kind: 'interviewDynamicAttribute', id: attribute },
      sources,
    );
    return resultMatches(result, operator, value);
  }
  if (rule.type === 'ego') {
    if (!('attribute' in rule.options)) return false;
    const { attribute } = rule.options;
    return attributeComparison(rule, attribute, codebook, read)('ego', sources);
  }
  // Nothing of this role is on screen, so nothing is true of it.
  if (about === undefined || sources.attributes[about] === undefined) {
    return false;
  }
  const connectivity = sources.connectivity ?? EMPTY_CONNECTIVITY;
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
        sources.types?.[about];
      return nodeType === undefined
        ? { min: 0, max: 0 }
        : connectivity.extremes(nodeType, edgeType);
    });
  }

  if (rule.type === 'node' && about === 'edge') return false;
  const { options } = rule;
  const attribute =
    'attribute' in options && options.attribute ? options.attribute : undefined;
  // A node rule is about the node itself, and an edge rule about the edge that a
  // form describes is about that edge. The entity is of the type that the rule
  // names: the protocol's validation holds the rule to the type that its text is
  // shown with.
  if (rule.type === 'node' || about === 'edge') {
    return attribute === undefined
      ? options.operator === 'EXISTS'
      : attributeComparison(rule, attribute, codebook, read)(about, sources);
  }
  // About a node, an edge rule asks of the edges that join the node to others.
  if (attribute === undefined) {
    const has = id !== undefined && connectivity.degree(id, options.type) > 0;
    return options.operator === 'EXISTS' ? has : !has;
  }
  if (id === undefined) return false;
  const matches = attributeComparison(rule, attribute, codebook, read);
  return connectivity
    .edgesOf(id)
    .some(
      (edge) =>
        edge.type === options.type &&
        matches('edge', sourcesOfJoiningEdge(edge, sources)),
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
