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
// smaller filled buttons, with icons in the full text colour. They keep a
// 44px touch target even at the smallest text size, except on a screen under
// 400px along the bar, where they may shrink with the bar's other controls to
// the 24px minimum target size of WCAG 2.2 AA (see `barControlVariants`).
export const BAR_OPTION_BUTTON = { variant: 'default', size: 'md' } as const;
export const barOptionIconClassName = cx(
  'min-h-[44px] min-w-[44px] [&>.lucide]:h-[1.5em] [@media(max-height:400px)]:min-h-[24px] [@media(max-height:400px)]:min-w-[24px] [@media(max-width:400px)]:min-h-[24px] [@media(max-width:400px)]:min-w-[24px]',
  barIconButtonClassName,
);
