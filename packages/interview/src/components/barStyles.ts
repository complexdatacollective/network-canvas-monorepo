import { cx } from '@codaco/fresco-ui/utils/cva';

// Icon buttons hold a fixed size, and the bar shrinks the wrapper around them.
// Button already caps its width at the wrapper's; this caps its height too.
const barIconButtonClassName = 'max-h-full';

// Back and Next are the bar's main buttons, at the `xl` size with large
// arrows, sharing one pill. Next turns green when the stage is ready to
// continue.
export const BAR_MAIN_BUTTON = { variant: 'text', size: 'xl' } as const;
export const barMainIconClassName = cx(
  '[&>.lucide]:h-[2em]',
  barIconButtonClassName,
);

// The bar's optional buttons (exit, text size, language, passphrase) are one
// size smaller, and their icons are dimmed until the button is pointed at, so
// they stay quieter than Back and Next. The muted colour is the text colour
// mixed with the surface behind it rather than made transparent, so the
// icon's overlapping strokes do not add up to brighter patches. The icon
// follows the text colour, which the button's hover changes and transitions
// together with its fill.
export const BAR_OPTION_BUTTON = { variant: 'text', size: 'lg' } as const;
export const barOptionIconClassName = cx(
  'text-[color-mix(in_oklab,var(--scoped-bg)_50%,currentColor)] [&>.lucide]:h-[1.5em]',
  barIconButtonClassName,
);
