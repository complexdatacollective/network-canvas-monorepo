import type { CreateFormFieldProps } from '@codaco/fresco-ui/form/Field/types';

import {
  ValuePicker,
  type ValuePickerProps,
} from '../../codebook/dynamicAttributes/ValuePicker.tsx';
import type { ValueDraft } from './functionDraft.ts';

type ParameterValueFieldProps = Omit<
  CreateFormFieldProps<
    ValueDraft,
    'div',
    Pick<ValuePickerProps, 'parameter' | 'source' | 'limits'>
  >,
  'value' | 'onChange'
> &
  Readonly<{
    value: ValueDraft;
    /** Told whether the value was chosen from the list or typed. */
    onChange: ValuePickerProps['onChange'];
  }>;

/**
 * The value of one parameter of a function, chosen as the value of a dynamic
 * attribute is (`ValuePicker`), as the control of a form field.
 */
export function ParameterValueField({
  id,
  value,
  onChange,
  parameter,
  source,
  limits,
  disabled = false,
  readOnly = false,
  'aria-invalid': invalid = false,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
}: ParameterValueFieldProps) {
  return (
    <ValuePicker
      id={id}
      parameter={parameter}
      draft={value}
      onChange={onChange}
      source={source}
      limits={limits}
      invalid={invalid}
      disabled={disabled}
      readOnly={readOnly}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
    />
  );
}
