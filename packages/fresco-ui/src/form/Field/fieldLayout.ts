import { cx } from '../../utils/cva';

/**
 * How an `inline` field divides its width between its label and its control
 * while they are side by side:
 *
 * - `'content'`: the control is as wide as it is drawn, and the label takes
 *   the rest. For a control that has a width of its own, such as a switch.
 * - `'half'`: the label and the control take half each. For a control that
 *   fills the width it is given, such as a text box, a list of options or a
 *   scale, which would otherwise be drawn with almost no width.
 *
 * Halves are side by side in a slightly narrower field than a label and a
 * control with a width of its own, since neither can squeeze the other. Both
 * have room in a form in a side panel (a Family Pedigree's, whose fields are
 * about 24em wide) and in a card inside a popover.
 */
export type InlineControlWidth = 'content' | 'half';

type FieldLayoutOptions = Readonly<{
  inline?: boolean;
  inlineControlWidth?: InlineControlWidth;
}>;

/**
 * The classes of the elements that lay out a field's label and control, as
 * `BaseField` draws them: the label above the control or, for an `inline`
 * field, beside it once the field's own container is wide enough, and above
 * it below that. A container query, not a viewport breakpoint, so that a
 * field adapts to where it is placed (a narrow sidebar, say) rather than to
 * the screen.
 *
 * Exported so that something that draws a field in its own markup (the form
 * editor's field blocks) lays it out by the same rule, and cannot fall behind
 * a change to it.
 *
 * - `container`: the query container (only for an `inline` field: see
 *   `BaseField`).
 * - `row`: the label and the control, in a column or, side by side, a row.
 * - `label`: the label and its hint.
 * - `control`: the control.
 */
export function fieldLayoutClasses({
  inline = false,
  inlineControlWidth = 'content',
}: FieldLayoutOptions) {
  const halves = inline && inlineControlWidth === 'half';
  return {
    container: cx(inline && '@container', 'flex flex-col'),
    row: cx(
      inline &&
        (halves
          ? '@min-2xs:flex-row @min-2xs:justify-between @min-2xs:gap-4'
          : '@min-xs:flex-row @min-xs:justify-between @min-xs:gap-4'),
      'flex flex-col',
    ),
    // An inline field's label is spaced from the control only while the two
    // are stacked.
    label: cx(
      inline && 'min-w-0',
      inline && (halves ? '@max-2xs:mb-2 @min-2xs:flex-1' : '@max-xs:mb-2'),
    ),
    control: cx(inline && (halves ? 'min-w-0 @min-2xs:flex-1' : 'shrink-0')),
  };
}
