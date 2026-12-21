'use client';

import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import * as React from 'react';

import { useShouldSkipAnimations } from './hooks/useSafeAnimate';
import InfoIcon from './icons/info.svg.react';
import SuccessIcon from './icons/success.svg.react';
import WarningIcon from './icons/warning.svg.react';
import Surface from './layout/Surface';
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
 * around it. The interview theme (`interview:`) keeps the solid treatment: a
 * full fill in the alert's colour, its contrast ink and a pressed-in edge.
 * `--alert-tint` comes from the theme, so a dark theme can use a stronger
 * tint.
 */
const alertVariants = cva({
  base: [
    'my-6 flex w-full items-start text-inherit first:mt-0 last:mb-0',
    'bg-[color-mix(in_oklab,var(--alert-color)_var(--alert-tint,9%),transparent)]',
    'interview:inset-surface',
  ],
  variants: {
    variant: {
      default:
        'interview:bg-surface interview:text-surface-contrast interview:[--link-underline-active:initial] interview:[--link-underline-rest:initial] interview:[--link:var(--surface-link)] [--alert-color:currentColor]',
      info: 'interview:bg-info interview:text-info-contrast interview:[--link:var(--info-contrast)] [--alert-color:var(--info)]',
      destructive:
        'interview:bg-destructive interview:text-destructive-contrast interview:[--link:var(--destructive-contrast)] [--alert-color:var(--destructive)]',
      success:
        'interview:bg-success interview:text-success-contrast interview:[--link:var(--success-contrast)] [--alert-color:var(--success)]',
      warning:
        'interview:bg-warning interview:text-warning-contrast interview:[--link:var(--warning-contrast)] [--alert-color:var(--warning)]',
      accent:
        'interview:bg-accent interview:text-accent-contrast interview:[--link:var(--accent-contrast)] [--alert-color:var(--accent)]',
    },
    // The two themes space an alert differently, so the spacing comes from
    // custom properties that each theme sets. The utilities that read them
    // carry no theme prefix, so a caller's own padding, gap or corner class
    // replaces them in either theme.
    density: {
      default: [
        'gap-(--alert-gap) rounded-(--alert-radius) px-(--alert-px) py-(--alert-py)',
        '[--alert-gap:--spacing(3)] [--alert-px:--spacing(5)] [--alert-py:--spacing(4)] [--alert-radius:var(--radius-base,1.75rem)]',
        'interview:[--alert-gap:--spacing(4)] interview:[--alert-px:--spacing(6)]',
        'shadow-[inset_0_-3px_0_color-mix(in_oklab,var(--alert-color)_16%,transparent)]',
      ],
      compact: [
        'dashboard:text-sm gap-(--alert-gap) rounded-(--alert-radius) px-(--alert-px) py-(--alert-py)',
        '[--alert-gap:--spacing(2.5)] [--alert-px:--spacing(3.5)] [--alert-py:--spacing(2)] [--alert-radius:calc(var(--radius-base,1.75rem)*0.5)]',
        'interview:[--alert-gap:--spacing(3)] interview:[--alert-px:--spacing(4)] interview:[--alert-py:--spacing(3)] interview:[--alert-radius:var(--radius-base,1.75rem)]',
        'shadow-[inset_0_-2px_0_color-mix(in_oklab,var(--alert-color)_16%,transparent)]',
        'interview:items-center',
      ],
    },
  },
  defaultVariants: {
    variant: 'default',
    density: 'default',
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
type Density = NonNullable<VariantProps<typeof alertVariants>['density']>;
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
const alertIconVariants = cva({
  base: 'interview:text-inherit inline-flex shrink-0 items-center justify-center text-[color-mix(in_oklab,var(--alert-color)_75%,currentColor)]',
  variants: {
    density: {
      default: 'interview:mt-0 interview:size-14 -mt-0.5 size-7',
      compact:
        'interview:mt-0 interview:size-7 mt-[calc(0.5lh-0.625rem)] size-5',
    },
  },
  defaultVariants: {
    density: 'default',
  },
});

const alertIconGraphicVariants = cva({
  base: 'size-full',
  variants: {
    density: {
      default: 'interview:size-12',
      compact: 'interview:size-6',
    },
  },
  defaultVariants: {
    density: 'default',
  },
});

type AlertProps = React.HTMLAttributes<HTMLDivElement> &
  VariantProps<typeof alertVariants> & {
    icon?: AlertIcon | null | false;
    contextLabel?: string | undefined;
  };

const Alert = React.forwardRef<HTMLDivElement, AlertProps>(
  (
    {
      className,
      variant = 'default',
      density,
      icon,
      contextLabel,
      children,
      ...props
    },
    ref,
  ) => {
    const shouldSkipAnimations = useShouldSkipAnimations();
    const iconMotion = useAlertIconMotion(variant);
    const IconComponent =
      icon === false ? null : (icon ?? variantIcons[variant]);
    const resolvedDensity: Density = density ?? 'default';
    const announcedContext = contextLabel ?? variantContextLabels[variant];

    return (
      <Surface
        ref={ref}
        role={variantRoles[variant]}
        spacing="none"
        shadow="none"
        className={cx(
          alertVariants({ variant, density }),
          tintedIconColours,
          className,
        )}
        noContainer
        maxWidth="3xl"
        {...props}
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
            className={alertIconVariants({ density: resolvedDensity })}
          >
            <IconComponent
              className={alertIconGraphicVariants({ density: resolvedDensity })}
            />
          </motion.span>
        )}
        <div className="min-w-0 flex-1">
          <span className="sr-only" lang="en">
            {announcedContext}:{' '}
          </span>
          {children}
        </div>
      </Surface>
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
