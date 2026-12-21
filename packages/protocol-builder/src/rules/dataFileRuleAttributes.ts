import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import type { Codebook } from '@codaco/protocol-validation';

import type { RuleDraft } from './rule.ts';
import type { RuleTargetType, RuleVariableOption } from './ruleCodebook.ts';

const messages = defineMessages({
  attributeNotMapped: {
    id: 'protocolBuilder.dataFileRules.attributeNotMapped',
    defaultMessage:
      'No column of the data file is mapped to this attribute, so this panel cannot be filtered by it.',
    description:
      'Why an attribute cannot be chosen for a filter rule of a side panel that lists the people in a data file. Each column of the file is mapped to an attribute in the same dialog, and the people in the panel have only the attributes that a column is mapped to. Shown in the list of attributes, and under the attribute control when a stored rule names one.',
  },
  ruleAttributeNotMapped: {
    id: 'protocolBuilder.dataFileRules.ruleAttributeNotMapped',
    defaultMessage:
      'No column of the data file is mapped to the attribute in this rule, so the people in this panel have no value for that attribute. Map a column to this attribute, or choose another attribute.',
    description:
      'Shown under a filter rule of a side panel that lists the people in a data file, when the rule is about an attribute to which no column of the file is mapped. The people in the panel have only the attributes that a column is mapped to, so the rule reads no value for anyone. Columns are mapped to attributes in the same dialog.',
  },
});

/**
 * The attributes that the rows of a data file carry, for the rules that read
 * those rows: the filter of a side panel that lists a data file. `nodeType`
 * is the node type that the file's columns are stored in, and `attributes`
 * the attributes that a column is mapped to (the panel's `columnMapping`).
 * The rows carry no other attribute, so a rule about one reads no value.
 *
 * A rule editor is told them by `DataFileRowAttributesProvider`.
 */
export type DataFileRowAttributes = Readonly<{
  nodeType: string;
  attributes: ReadonlySet<string>;
}>;

/**
 * Whether an attribute of the entity type `entityTypeId` of `target` is one
 * that the rows do not carry: an attribute of the node type that the file's
 * columns are stored in, to which no column is mapped. Rules about any other
 * type are left to the rule set's other checks.
 */
const isUnmapped = (
  rows: DataFileRowAttributes,
  target: RuleTargetType | undefined,
  entityTypeId: string | undefined,
  attribute: string,
): boolean =>
  target === 'node' &&
  entityTypeId === rows.nodeType &&
  !rows.attributes.has(attribute);

/**
 * A rule's attribute list with every attribute that the rows do not carry
 * marked as not available, giving the reason. An attribute that is already
 * not available keeps its own reason.
 */
export const withUnmappedAttributesUnavailable = (
  options: readonly RuleVariableOption[],
  rows: DataFileRowAttributes | undefined,
  target: RuleTargetType | undefined,
  entityTypeId: string | undefined,
  intl: IntlShape,
): readonly RuleVariableOption[] => {
  if (rows === undefined) return options;
  return options.map((option) =>
    option.unavailableReason === undefined &&
    isUnmapped(rows, target, entityTypeId, option.value)
      ? {
          ...option,
          unavailableReason: intl.formatMessage(messages.attributeNotMapped),
        }
      : option,
  );
};

/**
 * What is wrong with a rule that reads the rows of a data file, when it is
 * about an attribute that the rows do not carry; `undefined` otherwise.
 * Shown on the rule's row and refused by the rule set's validation alike.
 *
 * An attribute that is not in `codebook` is not reported here: the rule's
 * description already reports it as deleted (`missingAttribute`).
 */
export const unmappedRuleProblem = (
  rule: RuleDraft,
  rows: DataFileRowAttributes | undefined,
  codebook: Readonly<Codebook>,
  intl: IntlShape,
): string | undefined => {
  if (rows === undefined) return undefined;
  const type = rule.options?.type;
  const attribute = rule.options?.attribute;
  if (typeof attribute !== 'string' || attribute === '') return undefined;
  const variables =
    typeof type === 'string' ? codebook.node?.[type]?.variables : undefined;
  if (variables === undefined || !Object.hasOwn(variables, attribute)) {
    return undefined;
  }
  return isUnmapped(
    rows,
    rule.type === 'node' ? 'node' : undefined,
    typeof type === 'string' ? type : undefined,
    attribute,
  )
    ? intl.formatMessage(messages.ruleAttributeNotMapped)
    : undefined;
};
