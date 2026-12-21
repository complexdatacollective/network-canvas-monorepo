'use client';

import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import * as React from 'react';

import CloseButton from './CloseButton';
import { useShouldSkipAnimations } from './hooks/useSafeAnimate';
import InfoIcon from './icons/info.svg.react';
import SuccessIcon from './icons/success.svg.react';
import WarningIcon from './icons/warning.svg.react';
import {
  headingTagBelow,
  type HeadingTag,
  useEnclosingHeadingLevel,
} from './typography/EnclosingHeadingLevel';
import Heading from './typography/Heading';
import { paragraphVariants } from './typography/Paragraph';
import { useAlertIconMotion } from './useAlertIconMotion';
import { cva, cx, type VariantProps } from './utils/cva';

/**
 * Outside the interview theme an alert is a light tint of its colour with a
 * darker band along the bottom edge, and the text keeps the colour of the text
 * around it; links take the alert's colour (a default alert keeps the theme's
 * link colour).
 * The interview theme (`interview:`) keeps the solid treatment: a full fill in
 * the alert's colour, its contrast ink and a pressed-in edge, with links in
 * the ink, since the alert's colour would not show against the fill.
 * `--alert-tint` comes from the theme, so a dark theme can use a stronger
 * tint.
 *
 * The tint is the alert's colour mixed into the background published by the
 * surface that the alert sits on (`--published-bg`). The alert does not
 * publish its own colours, because its background reads the parent's
 * published value: publishing on the same element would make that value
 * refer to itself. It passes its background to its children instead, so a
 * control inside it, such as the close button, is drawn against it.
 *
 * The two themes space an alert differently, so the spacing comes from custom
 * properties that each theme sets. The utilities that read them carry no theme
 * prefix, so a caller's own padding, gap or corner class replaces them in
 * either theme.
 */
const alertVariants = cva({
  base: [
    'relative flex w-full items-start overflow-clip text-inherit',
    '[--alert-bg:color-mix(in_oklab,var(--alert-color)_var(--alert-tint,9%),var(--published-bg,var(--background)))]',
    'bg-(--alert-bg) *:[--published-bg:var(--alert-bg)]',
    'gap-(--alert-gap) px-(--alert-px) py-(--alert-py)',
    '[--alert-gap:--spacing(3)] [--alert-px:--spacing(5)] [--alert-py:--spacing(4)]',
    'interview:[--alert-gap:--spacing(4)] interview:[--alert-px:--spacing(6)]',
    'interview:[--link:currentColor]',
  ],
  variants: {
    variant: {
      default:
        'interview:[--alert-bg:var(--surface)] interview:text-surface-contrast [--alert-color:currentColor]',
      info: 'interview:[--alert-bg:var(--info)] interview:text-info-contrast [--alert-color:var(--info)] [--link:var(--info)]',
      destructive:
        'interview:[--alert-bg:var(--destructive)] interview:text-destructive-contrast [--alert-color:var(--destructive)] [--link:var(--destructive)]',
      success:
        'interview:[--alert-bg:var(--success)] interview:text-success-contrast [--alert-color:var(--success)] [--link:var(--success)]',
      warning:
        'interview:[--alert-bg:var(--warning)] interview:text-white [--alert-color:var(--warning)] [--link:var(--warning)]',
      accent:
        'interview:[--alert-bg:var(--accent)] interview:text-accent-contrast [--alert-color:var(--accent)] [--link:var(--accent)]',
    },
    fullWidth: {
      // A card among other content: rounded, with its edge and margins.
      false: [
        'my-6 rounded-(--alert-radius) [--alert-radius:var(--radius-base,1.75rem)] first:mt-0 last:mb-0',
        'shadow-[inset_0_-3px_0_color-mix(in_oklab,var(--alert-color)_16%,transparent)]',
        'interview:inset-surface',
      ],
      // A banner across the top of an app: square, with no edge of any kind.
      // The content sits in a middle column of readable width; the outer
      // columns share the rest equally, so the content stays centred on the
      // whole banner whether or not the end column holds a close button.
      true: [
        'my-0 rounded-none',
        'grid grid-cols-[minmax(0,1fr)_minmax(0,80ch)_minmax(auto,1fr)]',
      ],
    },
  },
  defaultVariants: {
    variant: 'default',
    fullWidth: false,
  },
});

/**
 * The illustrated icons draw their parts in the alert's own colour outside the
 * interview theme: a badge or sign in the alert's colour with pale marks, and
 * a white bulb with a blue base, a mustard filament and mustard rays. Inside
 * the interview theme none of these are set, so each icon falls back to the
 * colours it is drawn with.
 */
const tintedIconColours = [
  'dashboard:[--alert-icon-body:var(--alert-color)]',
  'dashboard:[--alert-icon-body-shade:oklch(from_var(--alert-color)_calc(l_-_0.07)_c_h)]',
  'dashboard:[--alert-icon-tick:oklch(var(--platinum))]',
  'dashboard:[--alert-icon-tick-shade:oklch(var(--platinum--dark))]',
  'dashboard:[--warning-icon-accent:oklch(var(--platinum))]',
  'dashboard:[--warning-icon-accent-dark:oklch(var(--platinum--dark))]',
  'dashboard:[--alert-bulb-glass:oklch(var(--white))]',
  'dashboard:[--alert-bulb-glass-shade:color-mix(in_oklab,oklch(var(--mustard))_18%,oklch(var(--white)))]',
  'dashboard:[--alert-bulb-base:oklch(var(--cerulean-blue))]',
  'dashboard:[--alert-bulb-base-shade:oklch(var(--cerulean-blue--dark))]',
  'dashboard:[--alert-bulb-filament:oklch(var(--mustard--dark))]',
  'dashboard:[--alert-bulb-rays:oklch(var(--mustard))]',
  'interview:[--warning-icon-accent:var(--alert-color)]',
  'interview:[--warning-icon-accent-dark:color-mix(in_oklab,var(--alert-color)_70%,black)]',
];

type Variant = NonNullable<VariantProps<typeof alertVariants>['variant']>;
type AlertIcon =
  | LucideIcon
  | React.ComponentType<React.SVGProps<SVGSVGElement>>;

// The illustrated icons are imported directly rather than through Icon, whose
// name lookup holds every Lucide icon: an Alert is often on an app's first
// screen, and that lookup would put the whole icon set in front of it.
const InfoAlertIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <InfoIcon className="size-32" {...props} />
);

const SuccessAlertIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <SuccessIcon className="size-32" {...props} />
);

const WarningAlertIcon = (props: React.SVGProps<SVGSVGElement>) => (
  <WarningIcon className="size-32" {...props} />
);

const variantIcons: Record<Variant, AlertIcon | null> = {
  default: null,
  info: InfoAlertIcon,
  destructive: WarningAlertIcon,
  success: SuccessAlertIcon,
  warning: WarningAlertIcon,
  // The accent (note/key-concept) variant shares the illustrated light-bulb
  // with `info`. Overridable via the `icon` prop.
  accent: InfoAlertIcon,
};

/**
 * Variant → live-region role. `role="alert"` carries implicit
 * aria-live="assertive" + aria-atomic="true" and is reserved for content
 * that must interrupt the user (errors). Everything else uses
 * `role="status"` (implicit aria-live="polite" + aria-atomic="true") so
 * announcements wait for the user to be idle.
 */
const variantRoles: Record<Variant, 'alert' | 'status'> = {
  default: 'status',
  info: 'status',
  success: 'status',
  warning: 'status',
  destructive: 'alert',
  accent: 'status',
};

/**
 * Visually-hidden context prefix announced before the alert content so
 * screen-reader users get the variant's semantic meaning that sighted
 * users get from color + icon. Prepended inside the content block to
 * avoid adding a flex slot (which would inherit the parent gap).
 */
const variantContextLabels: Record<Variant, string> = {
  default: 'Notice',
  info: 'Information',
  success: 'Success',
  warning: 'Warning',
  destructive: 'Error',
  accent: 'Note',
};

// A custom (line) icon is drawn in the alert's colour, a little darker than
// the colour itself; in the interview theme it takes the alert's ink.
const alertIconClassName =
  'interview:text-inherit interview:mt-0 interview:size-11 -mt-0.5 inline-flex size-7 shrink-0 items-center justify-center text-[color-mix(in_oklab,var(--alert-color)_75%,currentColor)]';

type AlertProps = React.HTMLAttributes<HTMLDivElement> & {
  variant?: Variant;
  icon?: AlertIcon | null | false;
  contextLabel?: string | undefined;
  /**
   * A banner across the full width of an app, such as the notices above
   * Architect's editor or Interviewer's screens: no rounded corners, no edge
   * or pressed-in border, and no margins.
   */
  fullWidth?: boolean;
  /**
   * Shows a close button. Pressing it hides the alert and calls
   * `onDismissed`.
   */
  dismissible?: boolean;
  /** Accessible name of the close button. Defaults to "Close". */
  dismissLabel?: string | undefined;
  onDismissed?: (() => void) | undefined;
};

const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  (
    {
      className,
      variant = 'default',
      icon,
      contextLabel,
      fullWidth = false,
      dismissible = false,
      dismissLabel,
      onDismissed,
      children,
      ...props
    },
    ref,
  ) => {
    const shouldSkipAnimations = useShouldSkipAnimations();
    const iconMotion = useAlertIconMotion(variant);
    const [dismissed, setDismissed] = React.useState(false);
    const IconComponent =
      icon === false ? null : (icon ?? variantIcons[variant]);
    const announcedContext = contextLabel ?? variantContextLabels[variant];

    if (dismissed) return null;

    return (
      <div
        ref={ref}
        role={variantRoles[variant]}
        className={cx(
          alertVariants({ variant, fullWidth }),
          tintedIconColours,
          className,
        )}
        {...props}
      >
        <div
          className={cx(
            'flex min-w-0 flex-1 items-start gap-(--alert-gap)',
            fullWidth && 'col-start-2',
          )}
        >
          {IconComponent && (
            <motion.span
              aria-hidden="true"
              style={iconMotion.style}
              viewport={{ once: true }}
              onViewportEnter={(entry) => {
                if (shouldSkipAnimations) return;
                const target = entry?.target;
                if (target instanceof HTMLElement) iconMotion.play(target);
              }}
              className={alertIconClassName}
            >
              <IconComponent className="interview:size-10 size-full" />
            </motion.span>
          )}
          <div className="min-w-0 flex-1">
            <span className="sr-only" lang="en">
              {announcedContext}:{' '}
            </span>
            {children}
          </div>
        </div>
        {dismissible && (
          <CloseButton
            size="sm"
            title={dismissLabel}
            className={cx(
              '-my-1 shrink-0',
              fullWidth && 'col-start-3 justify-self-end',
            )}
            onClick={() => {
              setDismissed(true);
              onDismissed?.();
            }}
          />
        )}
      </div>
    );
  },
);
Alert.displayName = 'Alert';

export type AlertTitleProps = React.HTMLAttributes<HTMLHeadingElement> & {
  /**
   * Where this title sits in the page's heading outline, when the surrounding
   * outline does not already say.
   *
   * An alert can be raised anywhere — beside a page title, inside a section,
   * within a dialog — and a heading level is only correct relative to the
   * heading above it. Fixed at `h4`, an alert raised under an `h2` skips a
   * level, which is a `heading-order` failure and, for anyone navigating by
   * headings, a title that reads as belonging to a subsection that does not
   * exist. A dialog, and a section within it, each state the level they
   * enclose, so a title inside one lands one below the NEAREST of them
   * without being told; with no heading above it at all the level stays `h4`.
   *
   * Changes the element only. The title looks the same at every level,
   * because how it looks is about what the thing IS rather than about how
   * deep in the page it sits: a semibold title the size of the alert's text,
   * or, in the interview theme, the small all-caps treatment.
   */
  headingLevel?: HeadingTag;
};

const AlertTitle = React.forwardRef<HTMLParagraphElement, AlertTitleProps>(
  ({ className, headingLevel, ...props }, ref) => {
    // Derived rather than declared: an opt-in level is a level nobody opts
    // into. Every alert in the codebase was raised without one, so each dialog
    // that warns before deleting a participant's interviews put its `h4` under
    // its own `h2` title — the failure the prop was there to fix.
    const enclosingLevel = useEnclosingHeadingLevel();
    const tag =
      headingLevel ??
      (enclosingLevel === null ? 'h4' : headingTagBelow(enclosingLevel));

    return (
      <Heading
        level="h4"
        {...(tag === 'h4' ? {} : { render: React.createElement(tag) })}
        ref={ref}
        className={cx(
          'mt-0! text-[1em] font-bold not-last:mb-0.5',
          'interview:text-sm interview:font-black interview:tracking-widest interview:uppercase interview:not-last:mb-[0.5em]',
          className,
        )}
        {...props}
      />
    );
  },
);
AlertTitle.displayName = 'AlertTitle';

const AlertDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cx(paragraphVariants({ margin: 'none' }), className)}
    {...props}
  />
));
AlertDescription.displayName = 'AlertDescription';

export { Alert, AlertDescription, AlertTitle };
