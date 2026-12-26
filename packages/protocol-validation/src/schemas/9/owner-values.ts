import { readOwnProperty } from '@codaco/shared-consts';

import { type DefinitionOwner, ownerDefinitionOf } from './codebook/owners.ts';
import type { ValuesCodebook } from './codebook/values-codebook.ts';
import {
  CONTEXTUAL_ATTRIBUTES,
  DEFINITION_REFUSAL_REASONS,
  definitionContextualRefusal,
} from './contextual-attributes.ts';
import { parseDynamicValueName } from './dynamic-value-names.ts';
import { FUNCTION_DEFINITIONS } from './functions.ts';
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

/**
 * The values that each owner's definitions can read, besides functions and the
 * interview's contextual attributes.
 */
const READABLE_VALUES: Readonly<Record<DefinitionOwner['entity'], string>> = {
  node: 'a value of the node that this node type describes, or a value of the interview',
  edge: 'a value of the edge that this edge type describes, or a value of the interview',
  ego: 'a value of the ego, or a value of the interview',
  interview: 'a value of the interview',
};

const unknown = (what: string): OwnerValue => ({
  reason: 'unknown',
  problem: `reads ${what} that no longer exists`,
});

/**
 * What the value `name` is to the definitions of `owner`, which read only their
 * own entity, by the role of its kind (`node`, `edge`, `ego`), the interview's
 * dynamic attributes, the contextual attributes that an export can work out
 * (`definitionContextualRefusal`), and the owner's functions. They never read a
 * Label or a value of a stage.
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
  if (parsed.kind === 'contextual') {
    return {
      reason: 'outOfScope',
      problem: 'cannot read a value that only built-in wording can show',
    };
  }
  if (parsed.kind === 'contextualAttribute') {
    const { attribute } = parsed;
    const refusal = definitionContextualRefusal(owner.entity, attribute);
    if (refusal !== undefined) {
      return {
        reason: 'outOfScope',
        problem: `cannot read ${CONTEXTUAL_ATTRIBUTES[attribute].description}, ${DEFINITION_REFUSAL_REASONS[refusal]}`,
      };
    }
  }
  if ('role' in parsed && parsed.role !== owner.entity) {
    return {
      reason: 'outOfScope',
      problem: `can only read ${READABLE_VALUES[owner.entity]}`,
    };
  }
  switch (parsed.kind) {
    case 'attribute': {
      const variable = readOwnProperty(
        definition?.variables,
        parsed.variableId,
      );
      return variable === undefined
        ? unknown('an attribute')
        : { type: variable.type };
    }
    case 'dynamicAttribute':
    case 'interviewDynamicAttribute': {
      const { dynamicAttributes } =
        (parsed.kind === 'dynamicAttribute'
          ? definition
          : codebook.interview) ?? {};
      const dynamicAttribute = readOwnProperty(dynamicAttributes, parsed.id);
      return dynamicAttribute === undefined
        ? unknown('a dynamic attribute')
        : { type: dynamicAttribute.type };
    }
    case 'function': {
      const use = readOwnProperty(definition?.functions, parsed.id);
      return use === undefined
        ? unknown('a function')
        : { type: FUNCTION_DEFINITIONS[use.function].result };
    }
    case 'contextualAttribute':
      return { type: CONTEXTUAL_ATTRIBUTES[parsed.attribute].type };
    case 'condition':
    default:
      return { reason: 'outOfScope', problem: 'cannot read a condition' };
  }
};
