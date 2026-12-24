import type { StructuralCodebook } from './codebook/codebook.ts';
import type { FilterRule } from './filters/filter.ts';
import type { LocalizedString } from './localized-string.ts';
import type { VariableType } from './variables/types.ts';

// What the attribute that a rule names is. `definition-graph.ts` imports this
// module, so this module must not import that one: whether the attribute can be
// compared because it is encrypted is `ruleAttributeEncrypted`, there.

type RuleAttributeOption = Readonly<{
  /** Absent for an option of a Boolean attribute. */
  id?: string;
  label: LocalizedString;
  value: string | number | boolean;
}>;

/** The attribute, layout or dynamic attribute that a rule compares. */
export type RuleAttribute = Readonly<{
  kind: 'attribute' | 'layout' | 'dynamicAttribute';
  id: string;
  name: string;
  /**
   * The type whose operators compare it (`OperatorsByVariableType`). A layout
   * has the type of a location: both are positions, which a rule can only
   * check for being there or being the same.
   */
  type: VariableType;
  options?: readonly RuleAttributeOption[];
}>;

const entryOf = <T>(
  record: Readonly<Record<string, T>> | undefined,
  key: string | undefined,
): T | undefined =>
  record !== undefined && key !== undefined && Object.hasOwn(record, key)
    ? record[key]
    : undefined;

type RuleOwner = Readonly<{
  variables?: Readonly<
    Record<
      string,
      Readonly<{
        name: string;
        type: VariableType;
        options?: readonly RuleAttributeOption[] | undefined;
      }>
    >
  >;
  dynamicAttributes?: NonNullable<
    StructuralCodebook['interview']
  >['dynamicAttributes'];
}>;

const ownerOf = (
  codebook: StructuralCodebook,
  rule: Pick<FilterRule, 'type' | 'options'>,
): RuleOwner | undefined => {
  const entityType = 'type' in rule.options ? rule.options.type : undefined;
  switch (rule.type) {
    case 'node':
      return entryOf(codebook.node, entityType);
    case 'edge':
      return entryOf(codebook.edge, entityType);
    case 'ego':
      return codebook.ego;
    case 'interview':
      return codebook.interview;
    case 'function':
    default:
      return undefined;
  }
};

/**
 * What the `attribute` of a rule names: an attribute or a dynamic attribute of
 * the entity type that the rule is about, a layout (in a rule about a node of
 * any type), or a dynamic attribute of the interview. The rule itself does not
 * say which, because the ids of all of them are unique across the codebook.
 * Undefined for a rule that names no attribute, or one that does not exist.
 */
export const resolveRuleAttribute = (
  codebook: StructuralCodebook,
  rule: Pick<FilterRule, 'type' | 'options'>,
): RuleAttribute | undefined => {
  const id = 'attribute' in rule.options ? rule.options.attribute : undefined;
  if (id === undefined) return undefined;
  const owner = ownerOf(codebook, rule);
  const variable = entryOf(owner?.variables, id);
  if (variable !== undefined) {
    const { name, type, options } = variable;
    return { kind: 'attribute', id, name, type, ...(options && { options }) };
  }
  const layout =
    rule.type === 'node' ? entryOf(codebook.layouts, id) : undefined;
  if (layout !== undefined) {
    return { kind: 'layout', id, name: layout.name, type: 'location' };
  }
  const dynamicAttribute = entryOf(owner?.dynamicAttributes, id);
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
