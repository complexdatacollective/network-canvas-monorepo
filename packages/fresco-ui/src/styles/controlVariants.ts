import { cva, cx } from '../utils/cva';

// Small size variants for controls that should use a smaller scale, such as checkboxes
export const smallSizeVariants = cva({
  variants: {
    size: {
      sm: 'h-4.5',
      md: 'h-6',
      lg: 'h-8',
      xl: 'h-10',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

// Scale-specific Slider Variants (for VisualAnalogScale and LikertScale)
// Base UI's slider places the thumb itself, from the start edge of the track.
export const sliderRootVariants = cva({
  base: cx('relative flex w-full touch-none items-center select-none'),
  variants: {
    state: {
      normal: 'cursor-pointer',
      disabled: 'cursor-not-allowed opacity-50',
      readOnly: 'cursor-default',
      invalid: '',
    },
  },
  defaultVariants: {
    state: 'normal',
  },
});

export const sliderControlVariants = cva({
  base: cx('relative flex h-10 w-full items-center px-3'),
});

export const sliderTrackVariants = cva({
  base: cx(
    'inset-surface relative h-4 w-full rounded border-2',
    'transition-colors duration-200',
    // At the extreme values the thumb overflows the track edge; WebKit then
    // drops the track's inset-surface box-shadow. Promoting the track to its
    // own compositing layer makes the inset shadow rasterize independently of
    // the overflowing thumb.
    'transform-[translateZ(0)]',
  ),
  variants: {
    state: {
      normal: 'bg-input border-transparent',
      disabled: 'bg-input-contrast/5 border-transparent',
      readOnly: 'bg-input-contrast/10 border-transparent',
      invalid: 'bg-input border-destructive',
    },
  },
  defaultVariants: {
    state: 'normal',
  },
});

const sliderThumbOwnVariants = cva({
  base: cx(
    // Base UI sets the thumb's position along the track inline, from the
    // start edge, and the translate that centres it on that point.
    'absolute top-1/2 aspect-square -translate-1/2',
    // Appearance
    'block rounded-full',
    // focusable-within: the nested <input type="range"> receives focus, not the div
    'focusable-within [--focus-color:var(--primary)]',
    'transition-colors duration-200',
  ),
  variants: {
    state: {
      normal: 'bg-primary cursor-grab active:cursor-grabbing',
      pristine: 'bg-primary cursor-grab opacity-40 active:cursor-grabbing',
      disabled:
        'pointer-events-none bg-[color-mix(in_oklch,var(--input-contrast)_30%,currentColor)]',
      readOnly:
        'pointer-events-none bg-[color-mix(in_oklch,var(--input-contrast)_50%,currentColor)]',
      invalid: 'bg-destructive cursor-grab active:cursor-grabbing',
    },
  },
  defaultVariants: {
    state: 'normal',
  },
});

// Keeps its own fill and state colours so a thumb styled with this alone still
// looks like a thumb — `./styles/controlVariants` is a published entry point and
// consumers may use it without the surface variant below.
export const sliderThumbVariants = cva({
  composes: [smallSizeVariants, sliderThumbOwnVariants],
});

// The thumb's animated surface, rendered as a child of the thumb rather than on
// the thumb itself. base-ui registers the thumb element in the slider's
// internal thumb list, and handing it a `motion` component breaks that
// registration — which silently disables every track press, since base-ui can
// no longer resolve which thumb a press belongs to. Keeping the animated
// element nested leaves the thumb a plain element that base-ui can register.
//
// It repeats the thumb's fill (it covers the thumb exactly, so the two never
// disagree) because the press animation scales *this* element: without a fill
// of its own there would be nothing visible to scale. Opacity deliberately
// stays on the thumb, where it applies to this subtree once rather than
// compounding with itself.
export const sliderThumbSurfaceVariants = cva({
  base: cx(
    'block h-full w-full rounded-full',
    'transition-colors duration-200',
  ),
  variants: {
    state: {
      normal: 'bg-primary',
      pristine: 'bg-primary',
      disabled:
        'bg-[color-mix(in_oklch,var(--input-contrast)_30%,currentColor)]',
      readOnly:
        'bg-[color-mix(in_oklch,var(--input-contrast)_50%,currentColor)]',
      invalid: 'bg-destructive',
    },
  },
  defaultVariants: {
    state: 'normal',
  },
});

export const sliderTickContainerStyles = cx('absolute inset-0 w-full');

export const sliderTickStyles = cx(
  'h-full w-1 bg-[color-mix(in_oklab,var(--input)_70%,var(--input-contrast))]',
);

// Base variants for all 'control' like components (inputs, buttons, etc)
export const controlVariants = cva({
  base: cx(
    'flex min-w-fit items-center justify-between',
    'overflow-hidden',
    'truncate text-nowrap',
    'rounded',
    'border-2',
  ),
  variants: {
    size: {
      sm: '',
      md: '',
      lg: 'rounded-lg',
      xl: 'rounded-xl',
    },
  },
});

// Text size variants - can be composed with other variants for consistent text scaling
export const textSizeVariants = cva({
  variants: {
    size: {
      sm: 'text-sm',
      md: 'text-base',
      lg: 'text-lg',
      xl: 'text-xl',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

// Height variants for controls - separated from text size for flexibility
export const heightVariants = cva({
  variants: {
    size: {
      sm: 'h-10',
      md: 'h-12',
      lg: 'h-16',
      xl: 'h-20',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

// Explicit square widths for icon-only controls, one per heightVariants step.
// Shipped Safari does not derive a flex item's width from `aspect-ratio` and
// a definite height inside nested flex rows — it computes 0 and the control
// vanishes — so the width the ratio implies is stated outright. Keep this
// scale in lockstep with heightVariants above.
export const squareSizeVariants = cva({
  variants: {
    size: {
      sm: 'w-10',
      md: 'w-12',
      lg: 'w-16',
      xl: 'w-20',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

// Keep Lucide icons at text height while preserving their intrinsic ratio.
export const proportionalLucideIconVariants = cva({
  base: '[&>.lucide]:h-[1em] [&>.lucide]:max-h-full [&>.lucide]:w-auto [&>.lucide]:shrink-0',
});

// adds background and border styles for input-like controls
export const inputControlVariants = cva({
  base: cx('bg-input text-input-contrast'),
});

// Spacing between elements within a wrapper, such as icons and text
export const inlineSpacingVariants = cva({
  base: 'gap-2',
  variants: {
    size: {
      sm: 'gap-2',
      md: 'gap-2',
      lg: 'gap-3',
      xl: 'gap-4',
    },
  },
});

export const wrapperPaddingVariants = cva({
  base: 'px-6',
  variants: {
    size: {
      sm: '',
      md: '',
      lg: 'px-8',
      xl: 'px-10',
    },
  },
});

// Spacing for groups of controls.
// Resets --focus-color so child focusable elements (radios, checkboxes) use
// currentColor instead of inheriting from a dark-background ancestor.
export const groupSpacingVariants = cva({
  base: '[--focus-color:currentColor]',
  variants: {
    size: {
      sm: 'gap-2 rounded-sm p-3',
      md: 'tablet-landscape:px-6 tablet-landscape:py-4 tablet-landscape:gap-4 gap-3 p-4',
      lg: 'tablet-portrait:gap-4 tablet-portrait:px-6 tablet-portrait:py-4 tablet-landscape:gap-6 tablet-landscape:px-8 tablet-landscape:py-6 gap-3 p-4',
      xl: 'tablet-portrait:gap-6 tablet-portrait:px-8 tablet-portrait:py-6 tablet-landscape:gap-8 tablet-landscape:p-10 tablet-landscape:py-8 gap-4 px-6 py-4',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

// Variants for placeholder text styling
export const placeholderVariants = cva({
  base: cx('placeholder:text-input-contrast/50 placeholder:italic'),
});

// Variants for multi-line text content areas (TextArea, RichTextEditor)
export const multilineContentVariants = cva({
  base: cx('min-h-[120px] w-full px-6 py-4'),
});

// State variants for controls handling disabled, readOnly, invalid, normal states
export const stateVariants = cva({
  base: cx('transition-colors duration-200'),
  variants: {
    state: {
      disabled: cx(
        'pointer-events-none cursor-not-allowed',
        'bg-input-contrast/5',
      ),
      readOnly: cx('cursor-default', 'bg-input-contrast/10'),
      invalid: cx('border-destructive'),
      normal: '',
    },
  },
  defaultVariants: {
    state: 'normal',
  },
});

// `stateVariants.readOnly` deliberately stays pointer-interactive: native text
// controls (Input, TextArea, RichTextEditor, Combobox/Select triggers) must
// keep focus, caret placement, and text selection while readOnly. Controls
// whose root element *is* the thing being pressed (Checkbox, ToggleButtonGroup
// options) need the opposite — compose this alongside `stateVariants` so they
// stop advertising hover/press affordances for an activation they swallow.
// Declares the same `state` keys as `stateVariants` (rather than `readOnly`
// alone) so `composes` keeps the full `state` union on the composed variant
// function instead of narrowing it to whichever key this contributes to.
export const inertReadOnlyVariants = cva({
  variants: {
    state: {
      disabled: '',
      readOnly: 'pointer-events-none',
      invalid: '',
      normal: '',
    },
  },
});

// As above, but adding focus and hover styles for interactive elements.
// The ring is applied in two ways so every control variant gets the same look:
//   1. `has-[…]:focus-styles` — wrapper <div> lights up when a nested
//      input/textarea/select receives focus (Input, TextArea, native Select).
//   2. `focus-visible:focus-styles` — covers the case where the element the
//      variants are applied to *is itself* focusable, e.g. Base UI's
//      `Select.Trigger` renders a <button> with these classes applied directly.
//      No-op for wrapper <div>s around inputs since they aren't tabbable.
const keyboardFocusRing = cx(
  'has-[input:focus-visible,textarea:focus-visible,select:focus-visible]:focus-styles focus-visible:focus-styles outline-(--focus-color,currentColor)',
  // Safari builds a date or time input out of separate fields for the day,
  // the month and so on, and puts focus on those. The input itself then
  // matches `:focus` and never `:focus-visible`, however focus reached it, so
  // the selector above leaves it with no ring. These inputs take typing, and
  // an input that takes typing rings however it was focused (a text input
  // rings on a click too), so `:focus` is the right test for them.
  'has-[input:is([type=date],[type=time],[type=datetime-local],[type=month],[type=week]):focus]:focus-styles',
);

export const interactiveStateVariants = cva({
  base: cx('transition-colors duration-200'),
  variants: {
    state: {
      // A disabled control takes no focus, so it has no ring.
      disabled: cx('focus-within:border-input-contrast/50'),
      // A read-only control does take focus, and shows it by darkening its
      // border rather than with the ring.
      readOnly: cx('focus-within:border-input-contrast/70'),
      // The red border says the value is wrong, not which field the keyboard
      // is in, so an invalid control rings exactly as a valid one does.
      invalid: keyboardFocusRing,
      normal: keyboardFocusRing,
    },
  },
  defaultVariants: {
    state: 'normal',
  },
});

// Variants for displaying items in vertical or horizontal orientation
export const orientationVariants = cva({
  base: 'grid',
  variants: {
    orientation: {
      vertical: 'flex flex-col',
      horizontal: 'flex flex-row flex-wrap',
    },
    useColumns: {
      true: cx(
        '@xs:grid-cols-1',
        '@sm:grid-cols-2',
        '@md:grid-cols-2',
        '@lg:grid-cols-2',
        '@xl:grid-cols-2',
        '@2xl:grid-cols-3',
        '@3xl:grid-cols-3',
        '@5xl:grid-cols-4',
      ),
      false: '',
    },
  },
  compoundVariants: [
    {
      useColumns: true,
      class: 'grid! flex-none!',
    },
  ],
  defaultVariants: {
    orientation: 'vertical',
    useColumns: false,
  },
});

// `relative` is load-bearing: base-ui renders a hidden `position: absolute`
// form input inside each option. Without a positioned ancestor in the scroll
// content, that input resolves its containing block to the ScrollArea's
// non-scrolling outer wrapper, leaving it stranded at its un-scrolled
// natural-flow page position. Focusing it then auto-scrolls the whole dialog.
export const groupOptionVariants = cva({
  base: cx('relative flex items-center transition-colors duration-200'),
  variants: {
    size: {
      sm: 'gap-2',
      md: 'gap-3',
      lg: 'gap-4',
      xl: 'gap-5',
    },
    disabled: {
      true: 'cursor-not-allowed',
      false: 'cursor-pointer',
    },
    // `<label>`-wrapped options (CheckboxGroup) associate the label with the
    // control's hidden native input, not the visible pointer-events-none
    // control — so a read-only option needs pointer-events-none on the label
    // itself, or clicking anywhere on it still forwards a native label-click
    // activation to that hidden input, bypassing the control's own inertness.
    readOnly: {
      true: 'pointer-events-none cursor-default',
      false: '',
    },
  },
  defaultVariants: {
    size: 'md',
    disabled: false,
    readOnly: false,
  },
});

export const controlLabelVariants = cva({
  base: cx('leading-tight! text-balance select-none'),
  variants: {
    size: {
      sm: 'text-sm',
      md: 'text-base',
      lg: 'text-lg',
      xl: 'text-xl',
    },
  },
  defaultVariants: {
    size: 'md',
  },
});

// Dropdown item styling shared by the styled Select, Combobox, and
// DropdownMenu components. Hover/highlighted (and `data-open` for submenu
// triggers) backgrounds are derived from the popover surface mixed with the
// neutral color, so the tint stays consistent with whatever the popover is
// rendered on and adapts to theme changes. Selected uses a stronger mix plus
// `font-semibold` to stay distinct from the highlight cursor.
export const dropdownItemVariants = cva({
  base: cx(
    'flex cursor-pointer items-center gap-2 rounded-sm px-4 py-2',
    // A small gap between adjacent items, so neighbouring selected or checked
    // items, which share a solid background, still read as separate rows.
    // Set on the item rather than its list so every menu, select and combobox
    // gets the same spacing.
    '[:is([role^=menuitem],[role=option])+&]:mt-1',
    // No colour transition: the highlight follows the pointer and the arrow
    // keys, and an eased fill trails behind them — the row the pointer has
    // left still shows its fill while the next one is only starting to.
    'outline-none select-none',
    // Hover / highlighted / open: subtle translucent background
    'not-data-selected:not-data-checked:hover:bg-surface-1 not-data-selected:not-data-checked:hover:text-surface-1-contrast',
    'not-data-selected:not-data-checked:data-highlighted:bg-surface-1 not-data-selected:not-data-checked:data-highlighted:text-surface-1-contrast',
    'data-open:bg-surface-1 data-open:text-surface-1-contrast',
    // Selected / checked: solid background, won't be overridden by hover
    'data-selected:bg-surface-2 data-selected:text-surface-2-contrast data-selected:[&_.lucide]:text-sea-green',
    'data-checked:bg-surface-2 data-checked:text-surface-2-contrast data-checked:[&_.lucide]:text-sea-green',
    'data-disabled:cursor-not-allowed',
    'data-disabled:hover:bg-transparent',
  ),
  variants: {
    /** What a disabled item draws at half strength. */
    disabledDims: {
      // The whole item.
      item: 'data-disabled:opacity-50',
      // Only the parts marked `data-option-name`: the reason beside them,
      // which says why the option cannot be chosen, stays readable.
      name: 'data-disabled:[&_[data-option-name]]:opacity-50',
    },
  },
  defaultVariants: {
    disabledDims: 'item',
  },
});

// The width of a list that opens from a trigger (a select's or a combobox's),
// lined up with the trigger's start (`align="start"` on the positioner). It
// is never wider than the space beside the trigger: a minimum width wins over
// a maximum width, so each floor is itself capped at `--available-width`.
export const popupWidthVariants = cva({
  base: 'max-w-(--available-width)',
  variants: {
    width: {
      // Labels alone: as wide as the longest label, so each stays on one
      // line, and at least as wide as the trigger.
      content: 'w-max min-w-[min(var(--anchor-width),var(--available-width))]',
      // Options with a sentence beside or under them: as wide as the trigger,
      // and at least 20rem, so that the sentences wrap instead of setting the
      // list's width.
      trigger: 'w-(--anchor-width) min-w-[min(20rem,var(--available-width))]',
      // The same list drawn in place: as wide as the popover around it, with
      // the same floor. Outside a popover, where there is no
      // `--available-width`, the floor is 20rem.
      fill: 'w-full min-w-[min(20rem,var(--available-width,20rem))]',
    },
  },
  defaultVariants: {
    width: 'content',
  },
});

// The list of a select.
export const selectPopupVariants = cva({
  base: cx(
    'elevation-high rounded-sm border-2 border-transparent',
    // On a dark page a shadow does not set the list apart from what it covers.
    'dashboard:[[data-theme=dark]_&]:border-outline',
    'bg-surface-popover text-surface-popover-contrast',
    'max-h-96 overflow-auto',
  ),
  variants: {
    width: {
      content: popupWidthVariants({ width: 'content' }),
      trigger: popupWidthVariants({ width: 'trigger' }),
    },
  },
  defaultVariants: {
    width: 'content',
  },
});

// Variants for native select element styling
// Uses background-image approach similar to Tailwind forms plugin
// Icon is Lucide chevron-down with stroke-width 2.5. `currentColor` doesn't
// resolve inside a data URL (the SVG loads in its own document context), so
// we ship two literal-colored variants and swap on the `.scheme-dark`
// ancestor class of the interview, or on the dark theme of the page.
export const nativeSelectVariants = cva({
  base: cx(
    'size-full',
    'cursor-[inherit]',
    '[font-size:inherit]',
    'appearance-none border-none bg-transparent bg-none p-0 outline-none focus:ring-0',
    'disabled:bg-transparent', // Prevent browser default disabled background from overriding wrapper
    'bg-no-repeat',
    'bg-size-[1.2em_1.2em]',
    // The chevron belongs at the inline end, on the same edge as the padding
    // that reserves room for it. `background-position` has no logical
    // keywords, so that edge is two physical declarations rather than one
    // logical one; drop the RTL half and the arrow sits on top of the value
    // while the reserved space opens up on the other side.
    'bg-right rtl:bg-left',
    // Light scheme: dark chevron
    "bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%230f172a%22%20stroke-width%3D%222.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')]",
    // Dark scheme: light chevron
    "in-[.scheme-dark]:bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23f8fafc%22%20stroke-width%3D%222.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')]",
    "[[data-theme=dark]_&]:bg-[url('data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%2224%22%20height%3D%2224%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23f8fafc%22%20stroke-width%3D%222.5%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22%2F%3E%3C%2Fsvg%3E')]",
    'pe-[1.5em]', // Inline-end padding keeps text clear of the dropdown arrow
  ),
});

// The width of the border of a floating surface, such as a toolbar, a popover
// or a dialog. Surface's `floating` variant uses it, which gives the
// interview's toolbar its border. The interview's notices and its session
// controls (Exit, Display options and the passphrase key) use it too, so that
// they and the toolbar beside them always have a border of the same width. Each
// sets its own border colour or keeps the theme's outline colour. The width is
// also given as `--floating-border-width`, for anything drawn against the
// border, such as a popup's arrow.
export const floatingBorderVariants = cva({
  base: 'border-(length:--floating-border-width) [--floating-border-width:2px]',
});
