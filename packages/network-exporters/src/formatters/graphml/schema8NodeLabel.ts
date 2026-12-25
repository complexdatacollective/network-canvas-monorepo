import type { NodeDefinition, Variable } from '@codaco/protocol-validation';
import {
  entityPrimaryKeyProperty,
  type NcNode,
  readOwnProperty,
} from '@codaco/shared-consts';

import { isEncryptedAttribute } from '../../utils/encryptedAttribute';
import { getEntityAttributes } from '../../utils/general';

/** What the label of a node whose label attribute is encrypted says. */
export const ENCRYPTED_LABEL = 'Encrypted';

const LABEL_TYPES = new Set(['text', 'number', 'datetime', 'location']);

const containsName = (key: string) => /name/i.test(key);

/**
 * Whether `attribute` of `node` can label it: it has an answer that is
 * written as it is stored (a string or a number), or one that is encrypted,
 * and `variable`, the attribute's definition where it is read as one, gives
 * it a type whose answer reads as a name.
 */
const isLabelCandidate = (
  node: NcNode,
  attribute: string,
  variable: Variable | undefined,
) => {
  const value = readOwnProperty(getEntityAttributes(node), attribute);
  if (value === undefined || value === '') return false;
  if (variable !== undefined && !LABEL_TYPES.has(variable.type)) return false;
  if (isEncryptedAttribute(node, attribute, variable)) return true;
  return typeof value === 'string' || typeof value === 'number';
};

/**
 * The attribute that labels a node of a schema 8 node type, which has no
 * Label: the attribute named "name", else the first declared attribute whose
 * ID contains "name", else the first of the node's own attributes whose key
 * contains "name" (a column of a roster's data file, which a schema 8
 * interview stores under its heading), else the first text attribute with an
 * answer. Each in any mix of capital and lower-case letters.
 */
const labelAttributeOf = (
  variables: NodeDefinition['variables'],
  node: NcNode,
): string | undefined => {
  const declared = Object.entries(variables ?? {});

  const calledName = declared.find(
    ([, variable]) => variable.name.toLowerCase() === 'name',
  );
  if (
    calledName !== undefined &&
    isLabelCandidate(node, calledName[0], calledName[1])
  ) {
    return calledName[0];
  }

  const declaredMatch = declared.find(
    ([attribute, variable]) =>
      containsName(attribute) && isLabelCandidate(node, attribute, variable),
  );
  if (declaredMatch !== undefined) return declaredMatch[0];

  const ownMatch = Object.keys(getEntityAttributes(node)).find(
    (attribute) =>
      containsName(attribute) && isLabelCandidate(node, attribute, undefined),
  );
  if (ownMatch !== undefined) return ownMatch;

  return declared.find(
    ([attribute, variable]) =>
      variable.type === 'text' && isLabelCandidate(node, attribute, variable),
  )?.[0];
};

/**
 * The GraphML label of a node whose type has no Label, which only a schema 8
 * codebook lacks. A schema 8 interview is exported as it was collected, so
 * its nodes are labelled as the exporter labelled them before schema 9 (the
 * rules that `@codaco/network-exporters` 4.0.0 applies, and with which Fresco
 * exports a schema 8 interview): the answer of the attribute chosen by
 * `labelAttributeOf`, `Encrypted` where that answer is encrypted, and the
 * node type's name, else the node's ID, where no attribute is chosen.
 */
export const schema8NodeLabel = (
  definition: NodeDefinition | undefined,
  node: NcNode,
): string | undefined => {
  const variables = definition?.variables;
  const attribute = labelAttributeOf(variables, node);
  if (attribute === undefined) {
    return definition?.name ?? node[entityPrimaryKeyProperty];
  }
  if (
    isEncryptedAttribute(node, attribute, readOwnProperty(variables, attribute))
  ) {
    return ENCRYPTED_LABEL;
  }
  const value = readOwnProperty(getEntityAttributes(node), attribute);
  return typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : undefined;
};
