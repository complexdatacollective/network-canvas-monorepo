import { useAppIntl } from '@codaco/app-i18n/react';
import {
  dynamicValueNameFor,
  parseDynamicValueName,
} from '@codaco/protocol-validation';

import {
  attributeGroupMessages,
  entityGroupMessages,
  entityHeading,
  interviewHeading,
} from '../fields/attributeGroups.ts';
import {
  functionRowValue,
  parseFunctionRow,
} from '../fields/dynamicText/entityGroups.ts';
import type { VariablePickerOption } from '../fields/VariablePickerField.tsx';
import type { VariablePickerGroup } from '../fields/VariablePickerList.tsx';
import type { VariablePillProps } from '../fields/VariablePill.tsx';

// Story fixtures for the attribute picker and its list.

/** A reason for an attribute that cannot be used, as a caller words it. */
export const ANOTHER_FIELD =
  'Another field on this stage already uses this attribute.';
const UNVALIDATED =
  'The Household stage sets this attribute without validation, so it cannot also be collected here.';
const NO_LABELS = 'Add labels for its true and false answers first.';

/**
 * The names that text uses for two dynamic attributes of the node's type,
 * which its codebook entry declares.
 */
const NICKNAME = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: '0b6d4f3e-9a51-4c7e-8f2d-3e1a5b7c9d01',
});
const ADULT = dynamicValueNameFor({
  kind: 'dynamicAttribute',
  role: 'node',
  id: '7c2e9a14-5d3b-4f86-a0e1-2b4c6d8e0f12',
});

/**
 * The groups of the Attribute menu of an Alter Form, in the order and words
 * that every list uses (`attributeGroups.ts`), with some attributes that
 * cannot be used here.
 */
export function useAttributeGroups(): readonly VariablePickerGroup[] {
  const intl = useAppIntl();
  return [
    {
      id: 'node',
      label: intl.formatMessage(entityGroupMessages.attributes),
      entity: entityHeading(intl, 'node', undefined),
      options: [
        { value: 'name', label: 'name', type: 'text' },
        { value: 'gender', label: 'gender', type: 'categorical' },
        { value: 'age', label: 'age', type: 'number' },
        {
          value: 'sees_outside_work',
          label: 'sees_outside_work',
          type: 'boolean',
          unavailableReason: NO_LABELS,
        },
      ],
    },
    {
      id: 'node-dynamic',
      label: intl.formatMessage(attributeGroupMessages.dynamic),
      entity: entityHeading(intl, 'node', undefined),
      options: [
        { value: NICKNAME, label: 'Nickname', type: 'text' },
        { value: ADULT, label: 'Adult', type: 'boolean' },
      ],
    },
    {
      id: 'ego',
      label: intl.formatMessage(entityGroupMessages.attributes),
      entity: entityHeading(intl, 'ego', undefined),
      options: [
        {
          value: 'first_name',
          label: 'first_name',
          type: 'text',
          unavailableReason: ANOTHER_FIELD,
        },
        {
          value: 'household_role',
          label: 'household_role',
          type: 'categorical',
          unavailableReason: UNVALIDATED,
        },
        {
          value: 'employment_status',
          label: 'employment_status',
          type: 'categorical',
        },
      ],
    },
    {
      id: 'interview',
      label: intl.formatMessage(entityGroupMessages.functions),
      entity: interviewHeading(intl),
      options: [
        { value: functionRowValue('today', undefined), label: 'Today’s date' },
      ],
    },
  ];
}

/**
 * A row's pill: an attribute's in the colour of its type, with the border of a
 * dynamic attribute where it is one, and a function's.
 */
export const attributePill = ({
  value,
  label,
  type,
}: VariablePickerOption): VariablePillProps => ({
  name: label,
  ...(parseFunctionRow(value) !== undefined
    ? { kind: 'function' }
    : type !== undefined && { kind: type }),
  ...(parseDynamicValueName(value)?.kind === 'dynamicAttribute' && {
    dynamic: true,
  }),
});
