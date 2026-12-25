import type { ValuesCodebook } from './codebook/values-codebook.ts';
import { type DefinitionOwner, ownerDefinitionOf } from './definition-graph.ts';
import {
  DYNAMIC_ATTRIBUTE_TYPES,
  type DynamicAttributeType,
} from './dynamic-attributes.ts';
import { parseDynamicValueName } from './dynamic-value-names.ts';
import { FUNCTION_RESULT_TYPES } from './functions.ts';
import type { VariableType } from './variables/types.ts';

/**
 * What a name stands for where a dynamic attribute or a function of a codebook
 * owner writes it: a value of a type, or the reason that it cannot be read
 * there. `problem` is the end of a sentence whose subject is what reads it
 * ("This dynamic attribute", "The "Initials" function").
 */
export type OwnerValue =
  | Readonly<{ type: VariableType }>
  | Readonly<{
      reason: 'unknown' | 'outOfScope' | 'label';
      problem: string;
    }>;

/** The values that each owner's definitions can read, besides functions. */
const READABLE_VALUES: Readonly<Record<DefinitionOwner['entity'], string>> = {
  node: 'a value of the node that this node type describes, or a dynamic attribute of the interview',
  edge: 'a value of the edge that this edge type describes, or a dynamic attribute of the interview',
  ego: 'a value of the ego, or a dynamic attribute of the interview',
  interview: 'a dynamic attribute of the interview',
};

/**
 * The types that a dynamic attribute of an owner can have, in the order in
 * which they are offered. One of the interview is never a Text: a Text has no
 * fixed value, the interview has no ordinary attributes, and each function that
 * gives text reads a node or other text, so there would be nothing to read.
 */
export const dynamicAttributeTypesFor = (
  entity: DefinitionOwner['entity'],
): readonly DynamicAttributeType[] =>
  entity === 'interview'
    ? DYNAMIC_ATTRIBUTE_TYPES.filter((type) => type !== 'text')
    : DYNAMIC_ATTRIBUTE_TYPES;

const unknown = (what: string): OwnerValue => ({
  reason: 'unknown',
  problem: `reads ${what} that no longer exists`,
});

/**
 * What the value `name` is to the definitions of `owner`, which read only their
 * own entity, by the role of its kind (`node`, `edge`, `ego`), the interview's
 * dynamic attributes, and the owner's functions. They never read a Label, an
 * interview attribute or a value of a stage.
 */
export const ownerValueOf = (
  codebook: ValuesCodebook,
  owner: DefinitionOwner,
  name: string,
): OwnerValue => {
  const parsed = parseDynamicValueName(name);
  const definition = ownerDefinitionOf(codebook, owner);
  if (parsed === undefined) return unknown('a value');
  if (parsed.kind === 'label') {
    return { reason: 'label', problem: 'cannot read a label' };
  }
  if (parsed.kind === 'intrinsic') {
    return {
      reason: 'outOfScope',
      problem: 'cannot read an interview attribute',
    };
  }
  if (parsed.kind === 'contextual') {
    return {
      reason: 'outOfScope',
      problem: 'cannot read a contextual attribute',
    };
  }
  if ('role' in parsed && parsed.role !== owner.entity) {
    return {
      reason: 'outOfScope',
      problem: `can only read ${READABLE_VALUES[owner.entity]}`,
    };
  }
  switch (parsed.kind) {
    case 'attribute': {
      const variables = definition?.variables ?? {};
      const variable = Object.hasOwn(variables, parsed.variableId)
        ? variables[parsed.variableId]
        : undefined;
      return variable === undefined
        ? unknown('an attribute')
        : { type: variable.type };
    }
    case 'dynamicAttribute':
    case 'interviewDynamicAttribute': {
      const dynamicAttributes =
        (parsed.kind === 'dynamicAttribute' ? definition : codebook.interview)
          ?.dynamicAttributes ?? {};
      const dynamicAttribute = Object.hasOwn(dynamicAttributes, parsed.id)
        ? dynamicAttributes[parsed.id]
        : undefined;
      return dynamicAttribute === undefined
        ? unknown('a dynamic attribute')
        : { type: dynamicAttribute.type };
    }
    case 'function': {
      const functions = definition?.functions ?? {};
      const use = Object.hasOwn(functions, parsed.id)
        ? functions[parsed.id]
        : undefined;
      return use === undefined
        ? unknown('a function')
        : { type: FUNCTION_RESULT_TYPES[use.function] };
    }
    case 'condition':
    default:
      return { reason: 'outOfScope', problem: 'cannot read a condition' };
  }
};
