import type { ValidationContradiction } from './validation-contradictions.ts';

type ContradictionDescriptor = Readonly<{
  id: string;
  defaultMessage: string;
  description: string;
}>;

/**
 * The descriptors as they are written, under the name the message extraction
 * looks for. The schema loads this module, so it cannot use
 * `@codaco/app-i18n/messages`: that is an optional peer of this package, and
 * it loads react-intl and React, which the export worker and any consumer
 * without React would then load with the schema.
 */
const defineMessages = <T extends Record<string, ContradictionDescriptor>>(
  messages: T,
): T => messages;

/** Localized, actionable summaries; the original message remains a technical diagnostic. */
export const validationContradictionMessages = defineMessages({
  invertedBounds: {
    id: 'protocolValidation.contradiction.invertedBounds',
    defaultMessage:
      'The minimum and maximum rules for {variables} leave no permitted answer. Adjust the bounds or the required-answer rule.',
    description:
      'Repair guidance for a validation contradiction. variables is a locale-formatted list of unchanged researcher-authored attribute names.',
  },
  maxLengthBelowEmail: {
    id: 'protocolValidation.contradiction.maxLengthBelowEmail',
    defaultMessage:
      'The maximum length for {variables} is too short for an email address. Raise the maximum length, or remove the email address rule.',
    description:
      'Repair guidance for a validation contradiction: the text answer must be an email address, but its maximum length is shorter than the shortest email address. variables is a locale-formatted list of unchanged researcher-authored attribute names.',
  },
  minSelectedExceedsOptions: {
    id: 'protocolValidation.contradiction.minSelectedExceedsOptions',
    defaultMessage:
      'The minimum selection for {variables} exceeds the available options. Add options or reduce the minimum.',
    description:
      'Repair guidance for a validation contradiction. variables is a locale-formatted list of unchanged researcher-authored attribute names.',
  },
  conflictingReferencePair: {
    id: 'protocolValidation.contradiction.conflictingReferencePair',
    defaultMessage:
      'The rules require {variables} to be both equal and different. Remove one of these conflicting rules.',
    description:
      'Repair guidance for a validation contradiction. variables is a locale-formatted list of unchanged researcher-authored attribute names.',
  },
  strictComparatorCycle: {
    id: 'protocolValidation.contradiction.strictComparatorCycle',
    defaultMessage:
      'The comparisons for {variables} form a cycle that no values can satisfy. Change a comparison to break the cycle.',
    description:
      'Repair guidance for a validation contradiction. variables is a locale-formatted list of unchanged researcher-authored attribute names.',
  },
  sameAsGroupConflict: {
    id: 'protocolValidation.contradiction.sameAsGroupConflict',
    defaultMessage:
      'The rules require {variables} to share a value, but their allowed values or date resolutions are incompatible. Align their rules and input controls.',
    description:
      'Repair guidance for a validation contradiction. variables is a locale-formatted list of unchanged researcher-authored attribute names.',
  },
  disjointBounds: {
    id: 'protocolValidation.contradiction.disjointBounds',
    defaultMessage:
      'The comparisons for {variables} cannot be satisfied within their allowed ranges. Adjust the ranges, comparisons, or input controls.',
    description:
      'Repair guidance for a validation contradiction. variables is a locale-formatted list of unchanged researcher-authored attribute names.',
  },
  oddDifferentFromCycle: {
    id: 'protocolValidation.contradiction.oddDifferentFromCycle',
    defaultMessage:
      'The rules require different values for {variables}, but too few values are available. Add allowed values or remove a conflicting rule.',
    description:
      'Repair guidance for a validation contradiction. variables is a locale-formatted list of unchanged researcher-authored attribute names.',
  },
  pinnedEqualDifferentFrom: {
    id: 'protocolValidation.contradiction.pinnedEqualDifferentFrom',
    defaultMessage:
      'The rules require different answers for {variables}, but their allowed ranges force the same value. Widen a range or change the comparison.',
    description:
      'Repair guidance for a validation contradiction. variables is a locale-formatted list of unchanged researcher-authored attribute names.',
  },
  pinnedDifferentFromParity: {
    id: 'protocolValidation.contradiction.pinnedDifferentFromParity',
    defaultMessage:
      'The fixed values and rules requiring different answers for {variables} cannot all be satisfied. Change a fixed value or a comparison.',
    description:
      'Repair guidance for a validation contradiction. variables is a locale-formatted list of unchanged researcher-authored attribute names.',
  },
}) satisfies Record<ValidationContradiction['class'], ContradictionDescriptor>;

const englishList = new Intl.ListFormat('en', {
  style: 'long',
  type: 'conjunction',
});

/**
 * A contradiction as the protocol's validation reports it: the English of the
 * same sentence that the attribute editor shows (`validationContradictionMessages`),
 * naming the attributes by `names`. The analyser's own `message` names rules by
 * their keys in the schema, so it is kept for diagnostics only. Each sentence
 * has one argument, `{variables}`, and no other ICU syntax, so it is filled in
 * without a message formatter; names are put in as they are written, as the
 * schema's other messages put them.
 */
export const contradictionSentence = (
  contradiction: Pick<ValidationContradiction, 'class'>,
  names: readonly string[],
): string =>
  // A function, so that a `$` in a name is put in as it is written and not
  // read as a replacement pattern.
  validationContradictionMessages[contradiction.class].defaultMessage.replace(
    '{variables}',
    () => englishList.format(names),
  );
