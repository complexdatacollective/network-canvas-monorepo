import { cx } from '@codaco/fresco-ui/utils/cva';

// Icon buttons hold a fixed size, and the bar shrinks the wrapper around them.
// Button already caps its width at the wrapper's; this caps its height too.
const barIconButtonClassName = 'max-h-full';

// Back and Next are the bar's main buttons, the same size as its other
// buttons but with larger arrows, sharing one pill. Next turns green when the
// stage is ready to continue.
export const BAR_MAIN_BUTTON = { variant: 'text', size: 'lg' } as const;
export const barMainIconClassName = cx(
  '[&>.lucide]:h-[2em]',
  barIconButtonClassName,
);

// The bar's optional buttons (exit, text size, language, passphrase) are
// smaller filled buttons, with icons in the full text colour. They never fall
// below the 44px touch target, even at the smallest text size.
export const BAR_OPTION_BUTTON = { variant: 'default', size: 'md' } as const;
export const barOptionIconClassName = cx(
  'min-h-[44px] min-w-[44px] [&>.lucide]:h-[1.5em]',
  barIconButtonClassName,
);
