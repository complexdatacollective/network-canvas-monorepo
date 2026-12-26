import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { IntlShape } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Field from '@codaco/fresco-ui/form/Field/Field';

import {
  makeMultiSelectValidation,
  type PropertyField,
} from '../../../form/arrayFields/MultiSelect.tsx';
import OptionalList from '../../../form/arrayFields/OptionalList.tsx';
import {
  useColumnOptionGetter,
  useColumnSectionShell,
  useOrphanedColumns,
  useRosterColumns,
} from './rosterColumns.ts';

/** Where a roster stage records the extra facts its cards show. */
const CARD_PROPERTIES = 'cardOptions.additionalProperties';

export const cardPropertiesMessages = defineMessages({
  fieldLabel: {
    id: 'protocolBuilder.cardDisplay.fieldLabel',
    defaultMessage: 'Card display properties',
    description:
      'Label of the list of extra attributes each roster card shows beneath the person’s name.',
  },
  fieldHint: {
    id: 'protocolBuilder.cardDisplay.fieldHint',
    defaultMessage:
      'Each card is given a title based on the node type’s label. You may also choose any additional roster attributes to show below it that will help participants recognize an alter.',
    description:
      'Guidance under the label of the list of extra attributes shown on a roster card. The node type’s label is the setting that says what each node is called.',
  },
  addLabel: {
    id: 'protocolBuilder.cardDisplay.addLabel',
    defaultMessage: 'Add new display property',
    description:
      'Button that adds one more attribute to what a roster card shows. Whole rather than a generic "Add", because a stage editor shows several lists at once and they would otherwise be indistinguishable to anyone navigating by a list of buttons.',
  },
  attributeColumn: {
    id: 'protocolBuilder.cardDisplay.attributeColumn',
    defaultMessage: 'Attribute',
    description:
      'Heading of the column of the card-details list holding which attribute of the data file a row shows.',
  },
  labelColumn: {
    id: 'protocolBuilder.cardDisplay.labelColumn',
    defaultMessage: 'Label',
    description:
      'Heading of the column of the card-details list holding the words the participant reads beside the attribute’s value on a card.',
  },
  labelPlaceholder: {
    id: 'protocolBuilder.cardDisplay.labelPlaceholder',
    defaultMessage: 'Age',
    description:
      'Example label shown in an empty label cell of the card-details list. An example rather than an instruction, so a translation should be an equally ordinary thing a study records about a person.',
  },
});

/**
 * The two columns of the card-details list, in the reader's own language.
 *
 * Built from a formatter rather than kept as a module constant, because a
 * `PropertyField` carries the words the researcher reads on the column heading
 * and in the empty cell beneath it.
 */
const cardPropertyColumns = (intl: IntlShape): PropertyField[] => [
  {
    fieldName: 'variable',
    control: 'attribute',
    label: intl.formatMessage(cardPropertiesMessages.attributeColumn),
  },
  {
    fieldName: 'label',
    control: 'localizedInput',
    label: intl.formatMessage(cardPropertiesMessages.labelColumn),
    placeholder: intl.formatMessage(cardPropertiesMessages.labelPlaceholder),
  },
];

/**
 * What a roster card shows besides a name.
 *
 * The name is always the card's title, so this is genuinely optional: a roster
 * of people with distinct names needs nothing more. It becomes essential the
 * moment two of them are called the same thing, which is what the extra
 * attributes are for.
 *
 * The attributes are those that the stage's column mapping stores, because a
 * person in the roster carries no other attribute.
 */
export default function RosterCardProperties() {
  const intl = useAppIntl();
  const columns = useRosterColumns();
  const orphans = useOrphanedColumns(
    'variable',
    CARD_PROPERTIES,
    columns.attributes,
  );
  const options = useColumnOptionGetter(columns.attributes, orphans.options);
  const shell = useColumnSectionShell(
    columns,
    cardPropertiesMessages.fieldHint,
  );
  const properties = useMemo(() => cardPropertyColumns(intl), [intl]);
  const validation = useMemo(
    () => makeMultiSelectValidation(properties, orphans.dangling),
    [orphans.dangling, properties],
  );

  return (
    // Mounted whatever the data file turned out to hold, including while it
    // is still being read. The stage saves its registered fields, so a list
    // that stopped mounting for an already-configured value would delete it
    // silently; `maxItems` of 0 hides the add control, which is all the empty
    // case needs.
    //
    // Not reset when another data file is chosen: every row names an
    // attribute, and a row whose attribute the new file's columns are still
    // mapped to stays right. A row whose attribute is no longer mapped is
    // refused (`useOrphanedColumns`).
    //
    // An `OptionalList`, so deleting the last row removes `cardOptions` from
    // the stage: a card titled with the node type's label and nothing else.
    <Field<typeof OptionalList>
      name={CARD_PROPERTIES}
      label={intl.formatMessage(cardPropertiesMessages.fieldLabel)}
      hint={shell.description}
      component={OptionalList}
      addButtonLabel={intl.formatMessage(cardPropertiesMessages.addLabel)}
      properties={properties}
      options={options}
      disabled={shell.disabled}
      // An orphan counts: the row holding it is one of the rows this limit
      // is counting, and it has to stay removable.
      maxItems={(columns.attributes?.length ?? 0) + orphans.options.length}
      {...validation}
    />
  );
}
