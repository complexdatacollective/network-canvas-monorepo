import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';

import type {
  ColumnOption,
  OptionGetter,
} from '../form/arrayFields/MultiSelect.tsx';

const messages = defineMessages({
  originalOrder: {
    id: 'protocolBuilder.sortOrder.originalOrder',
    defaultMessage: '*',
    description:
      'The choice a sort rule offers for "leave these in the order they already have" — the order network members were placed in, or the order a data file lists them in. Written as an asterisk because that is the value the protocol stores and the shorthand researchers already read in Architect; a language that has a better one-character shorthand may use it.',
  },
  originalOrderDescription: {
    id: 'protocolBuilder.sortOrder.originalOrderDescription',
    defaultMessage: 'The order in which the data file lists the people',
    description:
      'Shown under the asterisk choice in the Attribute picker of a roster stage’s starting sort order, saying what that choice means: the people are left in the order of the rows of the data file that the roster is imported from.',
  },
  usedByAnotherRow: {
    id: 'protocolBuilder.sortOrder.usedByAnotherRow',
    defaultMessage: 'Another row in this list already sorts by this.',
    description:
      'Shown in the Attribute picker of one row of a roster stage’s sort order, under a choice that cannot be made because another row in the same list already sorts by it.',
  },
  descending: {
    id: 'protocolBuilder.sortOrder.descending',
    defaultMessage: 'Descending',
    description:
      'Direction offered for one sort rule: highest or latest first.',
  },
  ascending: {
    id: 'protocolBuilder.sortOrder.ascending',
    defaultMessage: 'Ascending',
    description:
      'Direction offered for one sort rule: lowest or earliest first.',
  },
  missingProperty: {
    id: 'protocolBuilder.sortOrder.missingProperty',
    defaultMessage: '{property} — this attribute is no longer in the codebook',
    description:
      'Label of the only choice left standing for a sort rule that names an attribute a collaborator has since deleted. property is the attribute’s stored record id, which the researcher never chose and which is all that is left of it. Rendered inside a plain dropdown option, which can carry no styling, so the explanation is part of the label.',
  },
  missingPropertyRefusal: {
    id: 'protocolBuilder.sortOrder.missingPropertyRefusal',
    defaultMessage:
      'This rule points at an attribute no longer in the codebook. Choose another or delete the rule.',
    description:
      'Shown above a prompt’s sort rules when one of them names an attribute that has been deleted from the codebook — the protocol’s definition of what an interview records. Names both ways out, because the rule looks complete and is not.',
  },
});

/**
 * One property or attribute a sort rule may order by — what a caller passes
 * to `getSortOrderOptionGetter`: one of the subject's codebook attributes (via
 * `variablesForSubject`, converted to options), or, on a roster stage, one of
 * the attributes that its column mapping stores. Every variable type can be
 * sorted by, so nothing a caller passes is filtered out.
 *
 * `disabled` marks a property that has to be SHOWN without being selectable —
 * a value a rule still names that it cannot be pointed at because the
 * attribute has been deleted (see `unusableSortProperties`). It is a property
 * of the property, not of the rules using it: the getter disables an option a
 * rule already names, but that disabling ends the moment the rule points
 * somewhere else, and one of these must never become choosable again.
 */
export type SortableProperty = ColumnOption;

/**
 * The fixed "preserve the source order" choice every sort rule offers
 * alongside the subject's own properties — the order nodes were placed in a
 * bin/bucket, or the order they appear in the roster's data file.
 */
const ORIGINAL_ORDER_VALUE = '*';

const originalOrderOption = (intl: IntlShape): SortableProperty => ({
  value: ORIGINAL_ORDER_VALUE,
  label: intl.formatMessage(messages.originalOrder),
  description: intl.formatMessage(messages.originalOrderDescription),
});

export const directionOptions = (intl: IntlShape): SortableProperty[] => [
  { value: 'desc', label: intl.formatMessage(messages.descending) },
  { value: 'asc', label: intl.formatMessage(messages.ascending) },
];

// `allValues` is the array field's own value, so it is undefined until the
// field holds rows, and a partially-filled row has no `property` yet.
const hasSortProperty = (row: unknown): row is { property: string } =>
  typeof row === 'object' &&
  row !== null &&
  'property' in row &&
  typeof row.property === 'string';

/**
 * What reaches the rendered option: `value`, `label`, and — only when the
 * property carries it — `disabled`.
 *
 * `disabled` is omitted rather than written as `false` so an ordinary property
 * renders the same object it always did.
 * There is no `hint` alongside it: these render as native `<option>`s, which
 * carry text and nothing else, so a property that cannot be chosen has to say
 * why in its own label (`missingSortPropertyLabel`).
 */
const toOption = ({
  value,
  label,
  disabled,
  type,
  unavailableReason,
  description,
}: SortableProperty): SortableProperty => ({
  value,
  label,
  ...(disabled === true ? { disabled } : {}),
  ...(type === undefined ? {} : { type }),
  ...(unavailableReason === undefined ? {} : { unavailableReason }),
  ...(description === undefined ? {} : { description }),
});

/**
 * How a sort rule names an attribute that is no longer in the codebook, worded
 * the way the attribute pickers word it.
 *
 * Takes the reader's own formatter rather than reaching for one: this is a
 * label the caller renders, and a module-level English formatter here would
 * make the one option a dangling rule can still show the one option nobody can
 * read in their own language.
 */
export const missingSortPropertyLabel = (
  property: string,
  intl: IntlShape,
): string => intl.formatMessage(messages.missingProperty, { property });

/**
 * Why an attribute picker cannot choose the deleted attribute that a sort rule
 * still names, formatted for the picker to show under it.
 */
export const missingSortPropertyReason = (intl: IntlShape): string =>
  intl.formatMessage(messages.missingPropertyRefusal);

/**
 * What a researcher is told about a rule left pointing at a deleted attribute.
 *
 * The rule is not half-filled — it holds an id, and the id is exactly the
 * problem — so the generic "every row needs a value in each column" would be
 * both wrong and unhelpful. This one names the situation and both ways out.
 *
 * Encoded rather than formatted: it travels on `DanglingCells.message`, which
 * a `messageRuleValidation` rule hands to the form as a plain string, and
 * `FormErrors` decodes it where it is read.
 */
export const MISSING_SORT_PROPERTY_MESSAGE = createMessageError(
  messages.missingPropertyRefusal,
);

const ruleProperty = (rule: unknown): string | undefined => {
  if (typeof rule !== 'object' || rule === null) return undefined;
  const property = Reflect.get(rule, 'property');
  return typeof property === 'string' && property !== '' ? property : undefined;
};

/**
 * A property a rule names that it cannot be pointed at, with the option that
 * shows the researcher what it is and the sentence a row holding it is refused
 * with.
 *
 * The two travel together because they are the two halves of one answer: the
 * option says what the cell is showing, and the message says why it cannot
 * stay.
 */
export type UnusableSortProperty = Readonly<{
  option: SortableProperty;
  message: string;
}>;

/**
 * Sort keys these rules name that they cannot be pointed at, because the
 * property list no longer describes them.
 *
 * `SortRuleSchema.property` is `existence: 'unchecked'`, so a rule whose
 * attribute a collaborator deleted still validates and still saves — which is
 * right, because deleting an attribute must not make somebody else's stage
 * unopenable. But a cell renders from the option list, so a value no OFFERED
 * option carries leaves the control BLANK while the value behind it is
 * untouched: the researcher sees an empty required cell, cannot find out what
 * it points at, and saves the dangling reference straight back.
 *
 * So the value is offered back as its own option, labelled for what it is and
 * permanently `disabled` — readable as the current choice, never choosable
 * afresh, and never choosable again once the rule has been pointed elsewhere.
 *
 * `undefined` is "the caller does not know yet" and reports nothing. That is
 * the state every caller passes through: a prompt whose stage has not been
 * told what it collects has no codebook to be missing from, and judging its
 * rules there would report every one of them as dangling.
 *
 * An EMPTY list is not that state. A subject with nothing to sort by is a real
 * answer — a node type whose every attribute has been deleted, an external
 * data file with one column — and reading it as "not known yet" took the
 * option, the refusal and the label away all at once, exactly where a rule is
 * most certainly dangling: the control went blank and the researcher saved the
 * dangling rule straight back. So a caller that does not know says so with
 * `undefined`, and nothing else means it.
 */
export const unusableSortProperties = (
  rules: unknown,
  sortableProperties: readonly SortableProperty[] | undefined,
  intl: IntlShape,
): UnusableSortProperty[] => {
  if (!Array.isArray(rules) || sortableProperties === undefined) return [];
  const offered = new Set(sortableProperties.map(({ value }) => value));
  const unusable = new Map<string, UnusableSortProperty>();
  for (const rule of rules) {
    const property = ruleProperty(rule);
    if (
      property === undefined ||
      property === ORIGINAL_ORDER_VALUE ||
      offered.has(property)
    ) {
      continue;
    }
    unusable.set(property, {
      option: {
        value: property,
        label: missingSortPropertyLabel(property, intl),
        disabled: true,
      },
      message: MISSING_SORT_PROPERTY_MESSAGE,
    });
  }
  return [...unusable.values()];
};

/**
 * Builds the `OptionGetter` a sort-rule `MultiSelect` needs for its
 * `property` and `direction` columns — the bin/bucket sort order editors and
 * a roster stage's sort options all build on this one helper.
 *
 * Ported from Architect's two near-duplicate implementations
 * (`getSortOrderOptionGetter` for bin/bucket prompts, and
 * `SortOptionsForExternalData/getSortOrderOptionGetter` for roster sort),
 * which had drifted apart; this keeps the more hardened of the two, which
 * tolerates an `allValues` that is not yet an array of rows.
 */
/**
 * The values that rows other than the current one name. The current row's
 * value is counted once less, so a row is never told that its own choice is
 * taken.
 */
export const usedByOtherRows = (
  values: readonly string[],
  current: unknown,
): ReadonlySet<string> => {
  const others = [...values];
  const own = typeof current === 'string' ? others.indexOf(current) : -1;
  if (own !== -1) others.splice(own, 1);
  return new Set(others);
};

export const getSortOrderOptionGetter =
  (
    sortableProperties: readonly SortableProperty[],
    intl: IntlShape,
  ): OptionGetter =>
  (fieldName, rowValues, allValues) => {
    switch (fieldName) {
      case 'property': {
        const used = usedByOtherRows(
          Array.isArray(allValues)
            ? allValues.filter(hasSortProperty).map((row) => row.property)
            : [],
          rowValues.property,
        );
        const usedReason = intl.formatMessage(messages.usedByAnotherRow);

        return [originalOrderOption(intl), ...sortableProperties].map(
          (option) =>
            used.has(option.value) && option.unavailableReason === undefined
              ? {
                  ...toOption(option),
                  disabled: true,
                  unavailableReason: usedReason,
                }
              : toOption(option),
        );
      }
      case 'direction':
        return directionOptions(intl);
      default:
        return [];
    }
  };
