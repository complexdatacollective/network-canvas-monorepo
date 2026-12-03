import { useId, useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import type { ProtocolFieldDefinition } from '@codaco/interview';
import {
  ComponentTypesKeys,
  type InterfaceText,
  type LocaleTag,
  type Variable,
  type VariableType,
} from '@codaco/protocol-validation';

import { parameterShapeFor } from '../../codebook/variableParameters.ts';
import type { ProtocolLocalization } from '../../localization/localizedText.ts';
import { controlsForType, isOptionType } from '../collectableTypes.ts';
import { DrawnFieldControl } from './DrawnFieldControl.tsx';
import { fieldDefinitionOf } from './fieldDefinition.ts';

type InputControl = ProtocolFieldDefinition['component'];

const isInputControl = (value: string): value is InputControl =>
  ComponentTypesKeys.some((control) => control === value);

/** What a preview draws: the definition's field id, which nothing answers. */
const PREVIEW_FIELD = 'input-control-preview';

/**
 * The field that a preview of `control` draws: the control as it would
 * collect `variable`, or, with no attribute yet, a control of `type` with
 * the numerals 1, 2 and 3 (in the language's own digits, `formatNumber`)
 * for its options.
 *
 * With an attribute: its options, and its control's settings where the
 * control previewed takes settings of the same kind (the labels of a scale
 * are kept; a date picker's earliest and latest dates are not drawn on a
 * relative date picker, whose settings are of another kind). Its validation
 * is left out, so each control is drawn as itself: a required Toggle is not
 * swapped for Yes and No buttons. Undefined for a control that the type
 * cannot be collected with.
 */
export const previewDefinitionFor = ({
  control,
  type,
  variable,
  locale,
  formatNumber,
}: Readonly<{
  control: string;
  type: VariableType;
  variable: Readonly<Variable> | undefined;
  locale: LocaleTag;
  formatNumber: (value: number) => string;
}>): ProtocolFieldDefinition | undefined => {
  if (!isInputControl(control)) return undefined;
  const label = { [locale]: '' };
  if (!controlsForType(type).some(({ value }) => value === control)) {
    return undefined;
  }
  if (variable !== undefined) {
    const drawn = fieldDefinitionOf(PREVIEW_FIELD, variable, false, label);
    if (drawn === undefined) return undefined;
    const {
      validation: _validation,
      parameters,
      component: inUse,
      ...rest
    } = drawn;
    const sameSettings =
      parameterShapeFor(variable.type, control) ===
      parameterShapeFor(variable.type, inUse);
    return {
      ...rest,
      component: control,
      ...(sameSettings && parameters !== undefined && { parameters }),
    };
  }
  return {
    variable: PREVIEW_FIELD,
    label,
    type,
    component: control,
    ...(isOptionType(type) && {
      options: [1, 2, 3].map((value) => ({
        label: { [locale]: formatNumber(value) },
        value,
      })),
    }),
  };
};

/**
 * A small picture of an input control, drawn by the code that draws the
 * participant's control (`DrawnFieldControl`) at half its size, in the
 * language being edited: what the list of input controls shows beside each
 * control's name. A picture only: hidden from assistive technology, out of
 * the Tab order, and taking no pointer.
 */
export function InputControlPreview({
  control,
  type,
  variable,
  localization,
  locale,
  interfaceText,
}: Readonly<{
  control: string;
  /** The type of attribute that the control collects. */
  type: VariableType;
  /** The field's attribute, whose options and settings are drawn. */
  variable: Readonly<Variable> | undefined;
  localization: ProtocolLocalization | undefined;
  locale: LocaleTag;
  interfaceText: InterfaceText | undefined;
}>) {
  const intl = useAppIntl();
  const labelId = useId();
  const definition = useMemo(
    () =>
      previewDefinitionFor({
        control,
        type,
        variable,
        locale,
        formatNumber: (value) => intl.formatNumber(value),
      }),
    [control, type, variable, locale, intl],
  );
  return (
    <div
      aria-hidden
      inert
      data-input-control-preview={control}
      className="bg-surface-1 pointer-events-none flex h-14 w-28 shrink-0 items-center-safe overflow-hidden rounded-sm p-1 select-none"
    >
      <span id={labelId} hidden>
        {control}
      </span>
      {definition !== undefined && localization !== undefined && (
        // Drawn at twice the room it has, then halved, so the control keeps
        // its own proportions; centred in the box while it fits, and shown
        // from its top when it is taller.
        <div className="w-52 shrink-0 [zoom:0.5]">
          <DrawnFieldControl
            field={definition}
            labelledBy={labelId}
            localization={localization}
            locale={locale}
            interfaceText={interfaceText}
          />
        </div>
      )}
    </div>
  );
}
