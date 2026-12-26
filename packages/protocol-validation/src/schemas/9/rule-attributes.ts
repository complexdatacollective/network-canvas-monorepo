import { readOwnProperty } from '@codaco/shared-consts';

import {
  type DefinitionOwner,
  ownerDefinitionOf,
  ruleOwnerOf,
} from './codebook/owners.ts';
import type {
  ValuesCodebook,
  ValuesOption,
} from './codebook/values-codebook.ts';
import {
  CONTEXTUAL_ATTRIBUTES,
  type ContextualAttribute,
} from './contextual-attributes.ts';
import {
  AllOperators,
  type FilterOperator,
  type FilterRule,
  type FunctionRuleOperator,
  FunctionRuleOperators,
  isPresenceOperator,
  OperatorsByVariableType,
} from './filters/filter.ts';
import {
  FUNCTION_DEFINITIONS,
  type FunctionDefinition,
  type FunctionKind,
} from './functions.ts';
import type { VariableType } from './variables/types.ts';

// What the attribute that a rule names is. `definition-graph.ts` imports this
// module, so this module must not import that one: whether the attribute can be
// compared because it is encrypted is `ruleAttributeEncrypted`, there.

/**
 * The operators with which a rule can compare the result of the function
 * `kind`: those of the type of its result, and its own `comparisons`.
 */
export const functionRuleOperators = (
  kind: FunctionKind,
): readonly FunctionRuleOperator[] => {
  const { result, comparisons = [] }: FunctionDefinition =
    FUNCTION_DEFINITIONS[kind];
  const accepted = new Set<string>([
    ...(OperatorsByVariableType[result] ?? []),
    ...comparisons,
  ]);
  return FunctionRuleOperators.options.filter((operator) =>
    accepted.has(operator),
  );
};

/**
 * The operators with which a rule can compare a contextual attribute: those of
 * its type. A categorical one is always exactly one value, so a rule cannot count
 * its options or ask whether there is an answer.
 */
export const contextualRuleOperators = (
  attribute: ContextualAttribute,
): readonly FilterOperator[] => {
  const { type } = CONTEXTUAL_ATTRIBUTES[attribute];
  return type === 'categorical'
    ? ['EXACTLY', 'NOT', 'INCLUDES', 'EXCLUDES']
    : AllOperators.options.filter((operator) =>
        OperatorsByVariableType[type]?.includes(operator),
      );
};

/** The attribute, layout or dynamic attribute that a rule compares. */
type RuleAttribute = Readonly<{
  kind: 'attribute' | 'layout' | 'dynamicAttribute';
  id: string;
  name: string;
  /**
   * The type whose operators compare it (`OperatorsByVariableType`). A layout
   * has the type of a location: both are positions, which a rule can only
   * check for being there or being the same.
   */
  type: VariableType;
  options?: readonly ValuesOption[];
}>;

/**
 * What the `attribute` of a rule names: an attribute or a dynamic attribute of
 * the entity type that the rule is about, a layout (in a rule about a node of
 * any type), or a dynamic attribute of the interview. The rule itself does not
 * say which, because the ids of all of them are unique across the codebook.
 * Undefined for a rule that names no attribute, or one that does not exist.
 */
export const resolveRuleAttribute = (
  codebook: ValuesCodebook,
  rule: Pick<FilterRule, 'type' | 'options'>,
): RuleAttribute | undefined => {
  const id = 'attribute' in rule.options ? rule.options.attribute : undefined;
  if (id === undefined) return undefined;
  const ruleOwner = ruleOwnerOf(rule);
  const owner =
    ruleOwner === undefined
      ? undefined
      : ownerDefinitionOf(codebook, ruleOwner);
  const variable = readOwnProperty(owner?.variables, id);
  if (variable !== undefined) {
    const { name, type, options } = variable;
    return { kind: 'attribute', id, name, type, ...(options && { options }) };
  }
  const layout =
    rule.type === 'node' ? readOwnProperty(codebook.layouts, id) : undefined;
  if (layout !== undefined) {
    return { kind: 'layout', id, name: layout.name, type: 'location' };
  }
  const dynamicAttribute = readOwnProperty(owner?.dynamicAttributes, id);
  if (dynamicAttribute === undefined) return undefined;
  return {
    kind: 'dynamicAttribute',
    id,
    name: dynamicAttribute.name,
    type: dynamicAttribute.type,
    ...(dynamicAttribute.type === 'categorical' && {
      options: dynamicAttribute.options,
    }),
  };
};

/**
 * Whether the attribute that a rule names (`resolveRuleAttribute`) is a dynamic
 * attribute. Without a codebook, none is known to be one.
 */
export const namesDynamicAttribute = (
  codebook: ValuesCodebook | undefined,
  rule: Pick<FilterRule, 'type' | 'options'>,
): boolean =>
  codebook !== undefined &&
  resolveRuleAttribute(codebook, rule)?.kind === 'dynamicAttribute';

/**
 * What one rule compares, for the walks of what values read:
 * - `function`, the result of a function of the owner of the rule itself;
 * - `dynamicAttribute`, one of `owner`;
 * - `attribute`, an attribute of `owner`, or a layout. It may not exist, and
 *   `owner` is undefined where the rule names no type;
 * - `contextual`, a contextual attribute, by its name in text;
 * - `entity`, nothing but whether there is an entity.
 *
 * `presenceOnly`: the rule asks only whether there is an answer or a value, so
 * it does not read it.
 */
export type RuleTarget = Readonly<{ presenceOnly: boolean }> &
  (
    | Readonly<{ kind: 'entity' }>
    | Readonly<{ kind: 'function'; id: string }>
    | Readonly<{ kind: 'contextual'; name: string }>
    | Readonly<{ kind: 'dynamicAttribute'; owner: DefinitionOwner; id: string }>
    | Readonly<{
        kind: 'attribute';
        owner: DefinitionOwner | undefined;
        id: string;
      }>
  );

/**
 * What `rule` compares (`RuleTarget`). A rule about the interview always
 * compares a dynamic attribute, even one that does not exist. Any other rule
 * whose attribute is not known to be a dynamic attribute, as without a
 * codebook, compares an attribute.
 */
export const ruleTargetOf = (
  codebook: ValuesCodebook | undefined,
  rule: FilterRule,
): RuleTarget => {
  const presenceOnly = isPresenceOperator(rule.options.operator);
  if (rule.type === 'function') {
    return { kind: 'function', id: rule.options.function, presenceOnly };
  }
  if (rule.type === 'contextual') {
    return { kind: 'contextual', name: rule.options.attribute, presenceOnly };
  }
  const id = 'attribute' in rule.options ? rule.options.attribute : undefined;
  if (id === undefined) return { kind: 'entity', presenceOnly };
  const owner = ruleOwnerOf(rule);
  const isDynamicAttribute =
    rule.type === 'interview' || namesDynamicAttribute(codebook, rule);
  return owner !== undefined && isDynamicAttribute
    ? { kind: 'dynamicAttribute', owner, id, presenceOnly }
    : { kind: 'attribute', owner, id, presenceOnly };
};
