import { useId, useMemo } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { cx } from '@codaco/fresco-ui/utils/cva';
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
 * The width that a control is laid out at before it is scaled to fit: twice
 * the room in the box, so that it keeps its own proportions at half size;
 * wider for a Toggle Button Group, whose large round buttons would otherwise
 * stand one above another, and are three to a row at this width.
 */
const drawingWidthOf = (control: string) =>
  control === 'ToggleButtonGroup' ? 'w-130' : 'w-52';

/** The largest a preview is drawn at: half the control's own size. */
const LARGEST_SCALE = 0.5;

/**
 * The scale at which `drawing`, laid out at its own size, fits whole inside
 * the padding of `frame`: half size, or smaller for a control too tall or
 * too wide for the frame at half size.
 */
const fittingScale = (frame: HTMLElement, drawing: HTMLElement): number => {
  const style = getComputedStyle(frame);
  const room = {
    width:
      frame.clientWidth -
      Number.parseFloat(style.paddingLeft) -
      Number.parseFloat(style.paddingRight),
    height:
      frame.clientHeight -
      Number.parseFloat(style.paddingTop) -
      Number.parseFloat(style.paddingBottom),
  };
  const width = Math.max(drawing.offsetWidth, drawing.scrollWidth);
  const height = Math.max(drawing.offsetHeight, drawing.scrollHeight);
  if (width === 0 || height === 0) return LARGEST_SCALE;
  return Math.min(LARGEST_SCALE, room.width / width, room.height / height);
};

/**
 * The ref of a preview's drawing: keeps it scaled to fit its frame (its
 * parent), measured again whenever the drawing or the frame changes size.
 * The scale is set as `--preview-scale`, which the drawing's transform reads.
 */
const fitToFrame = (drawing: HTMLElement | null) => {
  const frame = drawing?.parentElement;
  if (drawing === null || frame === null || frame === undefined) {
    return undefined;
  }
  const fit = () => {
    drawing.style.setProperty(
      '--preview-scale',
      String(fittingScale(frame, drawing)),
    );
  };
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(drawing);
  observer.observe(frame);
  return () => observer.disconnect();
};

/**
 * A small picture of an input control, drawn by the code that draws the
 * participant's control (`DrawnFieldControl`) at half its size, or smaller
 * where that is needed for the whole control to fit, in the language being
 * edited: what the list of input controls shows beside each control's name.
 * A picture only: hidden from assistive technology, out of the Tab order,
 * and taking no pointer.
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
      className="bg-surface-1 pointer-events-none relative h-14 w-28 shrink-0 overflow-hidden rounded-sm p-1 select-none"
    >
      <span id={labelId} hidden>
        {control}
      </span>
      {definition !== undefined && localization !== undefined && (
        // Laid out at its own size (`drawingWidthOf`), then scaled to fit
        // the box whole and centred in it.
        <div
          ref={fitToFrame}
          className={cx(
            'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 scale-(--preview-scale,0.5)',
            drawingWidthOf(control),
          )}
        >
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
