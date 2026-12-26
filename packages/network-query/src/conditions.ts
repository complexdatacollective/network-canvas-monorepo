import type {
  AttributeDynamicValueRole,
  Condition,
  FilterRule,
  FunctionRuleOperator,
  ParsedDynamicValuePath,
  ValuesCodebook,
} from '@codaco/protocol-validation';
import {
  namesDynamicAttribute,
  parseDynamicValueName,
} from '@codaco/protocol-validation/label-reading';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  readOwnProperty,
} from '@codaco/shared-consts';

import { EMPTY_CONNECTIVITY } from './connectivity.ts';
import { numberOfEdgesOf } from './functions.ts';
import predicate from './predicate.ts';
import type { DynamicValueReading, LogicSources } from './sources.ts';

/** Reads the value that a path names in `sources`. */
export type ReadPath = (
  path: ParsedDynamicValuePath,
  sources: LogicSources,
) => DynamicValueReading;

/**
 * Whether a value that is worked out (a function's result, a dynamic
 * attribute or a contextual attribute) matches a rule's comparison: "has an answer" and "has no answer"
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

type FunctionRule = Extract<FilterRule, { type: 'function' }>;

const comparesNodes = (
  operator: FunctionRuleOperator,
): operator is 'MOST' | 'FEWEST' =>
  operator === 'MOST' || operator === 'FEWEST';

/**
 * Whether the node that the function `functionId` is about has the most, or the
 * fewest, edges of all the nodes of its own type in the whole interview. Nodes
 * that tie for the most, or for the fewest, all match. No node matches where
 * every node of the type has the same number, because then none stands out. A
 * node that is not saved yet, such as the card of a roster, is compared as one
 * of the nodes of its type, so its result does not change when it is saved.
 */
const standsOut = (
  functionId: string,
  operator: 'MOST' | 'FEWEST',
  sources: LogicSources,
): boolean => {
  const use = readOwnProperty(sources.functions, functionId);
  if (use?.function !== 'numberOfEdges') return false;
  const { about, edgeType } = use;
  const own = numberOfEdgesOf(sources, about, edgeType);
  if (own === undefined) return false;
  const connectivity = sources.connectivity ?? EMPTY_CONNECTIVITY;
  const id = sources.entityIds?.[about];
  // On a stage of several node types, the network knows the node's own type.
  const nodeType =
    (id === undefined ? undefined : connectivity.typeOf(id)) ??
    sources.types?.[about];
  if (nodeType === undefined) return false;
  const saved = connectivity.extremes(nodeType, edgeType);
  // The network does not have a node that is not saved yet.
  const min = Math.min(saved.min, own);
  const max = Math.max(saved.max, own);
  return min !== max && own === (operator === 'MOST' ? max : min);
};

/**
 * Whether the result of the function that `rule` names matches the rule, where
 * `sources` declares the function and `read` reads it. Conditions, filters and
 * skip logic all compare a function here.
 */
export const functionRuleHolds = (
  { options }: FunctionRule,
  sources: LogicSources,
  read: ReadPath,
): boolean => {
  const { function: id, operator, value } = options;
  return comparesNodes(operator)
    ? standsOut(id, operator, sources)
    : resultMatches(read({ kind: 'function', id }, sources), operator, value);
};

type ContextualRule = Extract<FilterRule, { type: 'contextual' }>;

/**
 * Whether the contextual attribute that `rule` names matches the rule. Its name
 * says whose it is. One of a node that is not on screen is not known, so nothing
 * is true of it. Conditions, filters and skip logic all compare one here.
 */
export const contextualRuleHolds = (
  { options }: ContextualRule,
  sources: LogicSources,
  read: ReadPath,
): boolean => {
  const parsed = parseDynamicValueName(options.attribute);
  if (parsed?.kind !== 'contextualAttribute') return false;
  if ('role' in parsed && sources.attributes[parsed.role] === undefined) {
    return false;
  }
  return resultMatches(read(parsed, sources), options.operator, options.value);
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

/**
 * How a rule compares the attribute `id` that it names, of the entity in a role
 * of the sources that it is given: the value of a dynamic attribute, or the
 * stored answer. Which of them it names is found once, for however many entities
 * are compared.
 */
const attributeComparison = (
  rule: Exclude<FilterRule, FunctionRule | ContextualRule>,
  id: string,
  codebook: ValuesCodebook | undefined,
  read: ReadPath,
): ((role: AttributeDynamicValueRole, where: LogicSources) => boolean) => {
  const { operator, value: other } = rule.options;
  if (namesDynamicAttribute(codebook, rule)) {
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
  rule: FilterRule,
  about: Condition['about'],
  sources: LogicSources,
  read: ReadPath,
): boolean => {
  const { codebook } = sources;
  // A function says itself which node it is read on.
  if (rule.type === 'function') return functionRuleHolds(rule, sources, read);
  if (rule.type === 'contextual') {
    return contextualRuleHolds(rule, sources, read);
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
 * through `conditionMet`, which reads values as logic does.
 */
export const conditionHoldsWith = (
  condition: Condition,
  sources: LogicSources,
  read: ReadPath,
): boolean => {
  const holds = (rule: FilterRule) =>
    ruleHolds(rule, condition.about, sources, read);
  return condition.join === 'AND'
    ? condition.rules.every(holds)
    : condition.rules.some(holds);
};
