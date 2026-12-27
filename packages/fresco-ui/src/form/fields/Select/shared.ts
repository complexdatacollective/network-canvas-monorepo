import type { ReactNode } from 'react';

import type { PresentationalText } from '../../../PresentationalText';
import {
  controlVariants,
  heightVariants,
  inlineSpacingVariants,
  inputControlVariants,
  interactiveStateVariants,
  stateVariants,
  textSizeVariants,
  wrapperPaddingVariants,
} from '../../../styles/controlVariants';
import { cva } from '../../../utils/cva';

// Overrides `controlVariants`' `min-w-fit`, which would widen the field to fit
// a long option label instead of letting it truncate.
const selectWrapperOwnVariants = cva({
  base: 'max-w-full min-w-0',
});

// Wrapper variants for select elements (shared by native and styled)
export const selectWrapperVariants = cva({
  composes: [
    textSizeVariants,
    heightVariants,
    controlVariants,
    inputControlVariants,
    inlineSpacingVariants,
    wrapperPaddingVariants,
    stateVariants,
    interactiveStateVariants,
    selectWrapperOwnVariants,
  ],
});

export type SelectOption = {
  value: string | number;
  /**
   * A label in a different language from the page — e.g. a locale autonym —
   * passes its `lang`/`dir`, which the rendered `<option>` carries so screen
   * readers switch pronunciation per option.
   */
  label: PresentationalText;
  /**
   * A sentence under the label in the styled select's list, saying what the
   * option does. The trigger shows the label alone, and the native select
   * shows no description.
   */
  description?: string;
  /**
   * A colour that the option stands for (a node type's), drawn as a dot
   * before the label in the styled select's list and trigger. Any CSS colour.
   * The native select shows no colour.
   */
  color?: string;
  /**
   * A small mark of what the option stands for, such as the glyph of a node
   * type, drawn before the label in the styled select's list and trigger.
   * Decoration only: hidden from assistive technology and not part of the
   * option's name. It must contain no control. The native select shows no
   * glyph.
   */
  glyph?: ReactNode;
  /**
   * A picture of what the option makes, such as the control that a field is
   * drawn with, drawn before the label in the styled select's list while it
   * is open. Decoration only: hidden from assistive technology, out of the
   * Tab order, and not part of the option's name, so typing to find an option
   * matches its label alone. The trigger and the native select show no
   * preview.
   */
  preview?: ReactNode;
  disabled?: boolean;
};

/**
 * A labelled set of options, rendered by the native select as a real
 * `<optgroup>`.
 *
 * The alternative callers reached for before this existed — a disabled,
 * value-less option standing in as a heading — is not a heading to anything:
 * a screen reader announces it as one more option, its decoration
 * ("-- Number Types --") lands inside the accessible name, and every such
 * heading collapses to the same empty `value`, which React reports as a
 * duplicate key.
 */
export type SelectOptionGroup = {
  label: PresentationalText;
  /**
   * A mark drawn before the group's label in the styled select's list, such
   * as the mark of a type of attribute. Decoration only: the label names the
   * group. The native select's `<optgroup>` shows no icon.
   */
  icon?: ReactNode;
  options: SelectOption[];
};

export type SelectOptionOrGroup = SelectOption | SelectOptionGroup;

export const isSelectOptionGroup = (
  option: SelectOptionOrGroup,
): option is SelectOptionGroup => 'options' in option;

/** Every selectable option, with group membership discarded. */
export const flattenSelectOptions = (
  options: readonly SelectOptionOrGroup[],
): SelectOption[] =>
  options.flatMap((option) =>
    isSelectOptionGroup(option) ? option.options : [option],
  );
