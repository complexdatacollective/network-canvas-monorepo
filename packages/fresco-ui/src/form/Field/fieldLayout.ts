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
 * - `'fill'`: the label is as wide as its words, and the control takes the
 *   rest. For a control that fills the width it is given beside a short
 *   label, such as a select in a row of settings. The label is centred on the
 *   control alone, not on what a control draws under itself. Fields that are
 *   one above the other can give their labels the same least width, and so
 *   line up their controls, with the property `--inline-label-width`, set on
 *   an element around them.
 *
 * Halves are side by side in a slightly narrower field than a label and a
 * control with a width of its own, since neither can squeeze the other. Both
 * have room in a form in a side panel (a Family Pedigree's, whose fields are
 * about 24em wide) and in a card inside a popover.
 */
export type InlineControlWidth = 'content' | 'half' | 'fill';

type FieldLayoutOptions = Readonly<{
  inline?: boolean;
  inlineControlWidth?: InlineControlWidth;
}>;

/** The classes of an `inline` field's parts, for each way to divide it. */
const INLINE_CLASSES: Record<
  InlineControlWidth,
  Readonly<{ row: string; label: string; control: string }>
> = {
  content: {
    row: '@min-xs:flex-row @min-xs:justify-between @min-xs:gap-4',
    label: '@max-xs:mb-2',
    control: 'shrink-0',
  },
  half: {
    row: '@min-2xs:flex-row @min-2xs:justify-between @min-2xs:gap-4',
    label: '@max-2xs:mb-2 @min-2xs:flex-1',
    control: 'min-w-0 @min-2xs:flex-1',
  },
  fill: {
    row: '@min-xs:flex-row @min-xs:items-start @min-xs:gap-4',
    // As high as a control, with its words in the middle. A long label wraps
    // before it leaves the control without room.
    label:
      '@max-xs:mb-2 @min-xs:flex @min-xs:min-h-12 @min-xs:max-w-2/3 @min-xs:min-w-(--inline-label-width,0px) @min-xs:shrink-0 @min-xs:flex-col @min-xs:justify-center',
    control: 'min-w-0 @min-xs:flex-1',
  },
};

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
  const beside = inline ? INLINE_CLASSES[inlineControlWidth] : undefined;
  return {
    container: cx(inline && '@container', 'flex flex-col'),
    row: cx(beside?.row, 'flex flex-col'),
    // An inline field's label is spaced from the control only while the two
    // are stacked.
    label: cx(inline && 'min-w-0', beside?.label),
    control: cx(beside?.control),
  };
}
