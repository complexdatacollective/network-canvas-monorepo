'use client';

import { motion } from 'motion/react';
import {
  createContext,
  type ElementType,
  forwardRef,
  useContext,
  useEffect,
} from 'react';

import { floatingBorderVariants } from '../styles/controlVariants';
import { cva, cx, type VariantProps } from '../utils/cva';
import ResponsiveContainer, {
  type ResponsiveContainerProps,
} from './ResponsiveContainer';

export const surfaceSpacingVariants = cva({
  base: '',
  variants: {
    section: {
      header: 'pb-0!',
      content: 'py-0!',
      footer: 'pt-0!',
      container: '',
    },
    spacing: {
      none: '',
      xs: 'px-4 py-3',
      sm: 'px-6 py-4',
      md: 'px-8 py-6',
      lg: 'px-10 py-8',
      xl: 'px-12 py-10',
    },
  },
  defaultVariants: {
    spacing: 'md',
    section: 'container',
  },
});

const surfaceOwnVariants = cva({
  // `overflow-clip` (not `overflow-hidden`) so Surface never becomes a
  // programmatic scroll container. `overflow-hidden` still allows
  // `scrollIntoView`/focus auto-scroll to move a descendant into view by
  // scrolling the Surface itself, which in dialogs pushes the header off
  // screen when content exceeds the clipped area.
  //
  // Padding (`spacing`) and shadow (`shadow`) are intentionally separate
  // axes: a Combobox popup wants compact padding but a heavy shadow when
  // stacked on top of another popover, and a floating bar wants subtle
  // padding with a strong shadow cue. Named `shadow` (not `elevation`) to
  // avoid clashing with the `elevation-*` Tailwind plugin utilities.
  base: 'publish-colors relative min-h-0 overflow-clip rounded',
  variants: {
    // `depth` is derived from nesting by the Surface component and is not
    // part of its public props; there is deliberately no default so that
    // class-level consumers (which only ever use `floating`) don't pick up
    // a surface background by accident.
    depth: {
      0: '[--surface-depth:0]',
      1: '[--surface-depth:1]',
      2: '[--surface-depth:2]',
      3: '[--surface-depth:3]',
      4: '[--surface-depth:4]',
    },
    series: {
      default: '',
      accent:
        '[--destructive-ink:var(--surface-accent-destructive)] [--link-underline-active:100%_3px] [--link-underline-rest:100%_1px] [--link:var(--surface-accent-link)]',
    },
    accentReset: {
      true: '[--destructive-ink:var(--surface-destructive)] [--link-underline-active:initial] [--link-underline-rest:initial] [--link:var(--surface-link)]',
    },
    // From the second level, the default ladder is too dark for the plain
    // destructive ink to reach AA in any theme.
    destructiveInk: {
      strong: '[--destructive-ink:var(--destructive-strong)]',
      plain: '[--destructive-ink:var(--surface-destructive)]',
    },
    floating: {
      true: cx(
        'text-surface-popover-contrast bg-surface-popover [--surface-depth:0]',
        floatingBorderVariants(),
      ),
    },
    shadow: {
      none: '',
      xs: 'shadow',
      sm: 'shadow-md',
      md: 'shadow-lg',
      lg: 'shadow-xl',
      xl: 'shadow-2xl',
    },
  },
  compoundVariants: [
    {
      depth: 0,
      series: 'default',
      class: 'text-surface-contrast bg-surface',
    },
    {
      depth: 1,
      series: 'default',
      class: 'text-surface-1-contrast bg-surface-1',
    },
    {
      depth: 2,
      series: 'default',
      class: 'text-surface-2-contrast bg-surface-2',
    },
    {
      depth: 3,
      series: 'default',
      class: 'text-surface-3-contrast bg-surface-3',
    },
    {
      depth: 4,
      series: 'default',
      class: 'text-surface-4-contrast bg-surface-4',
    },
    {
      depth: 0,
      series: 'accent',
      class: 'text-surface-accent-contrast bg-surface-accent',
    },
    {
      depth: 1,
      series: 'accent',
      class: 'text-surface-accent-1-contrast bg-surface-accent-1',
    },
    {
      depth: 2,
      series: 'accent',
      class: 'text-surface-accent-2-contrast bg-surface-accent-2',
    },
    {
      depth: 3,
      series: 'accent',
      class: 'text-surface-accent-3-contrast bg-surface-accent-3',
    },
    {
      depth: 4,
      series: 'accent',
      class: 'text-surface-accent-4-contrast bg-surface-accent-4',
    },
  ],
  defaultVariants: {
    series: 'default',
    shadow: 'md',
  },
});

export const surfaceVariants = cva({
  composes: [surfaceSpacingVariants, surfaceOwnVariants],
});

const MAX_SURFACE_DEPTH = 4;

const clampDepth = (depth: number): 0 | 1 | 2 | 3 | 4 => {
  if (depth <= 0) return 0;
  if (depth === 1) return 1;
  if (depth === 2) return 2;
  if (depth === 3) return 3;
  return 4;
};

const usesStrongInk = (series: 'default' | 'accent', depth: number) =>
  series === 'default' && depth >= 2;

export type SurfaceSeries = NonNullable<
  VariantProps<typeof surfaceVariants>['series']
>;

type SurfaceContextValue = {
  depth: number;
  series: SurfaceSeries;
};

const DEFAULT_SURFACE_CONTEXT: SurfaceContextValue = {
  depth: 0,
  series: 'default',
};

const RESET_SURFACE_CONTEXT: SurfaceContextValue = {
  depth: 1,
  series: 'default',
};

const SurfaceContext = createContext<SurfaceContextValue>(
  DEFAULT_SURFACE_CONTEXT,
);

/**
 * Returns the depth a Surface rendered at this point in the component tree will
 * use. The value may exceed the rendered token scale; Surface clamps its own
 * visual treatment while retaining the true nesting depth for descendants.
 */
export const useSurfaceDepth = () => useContext(SurfaceContext).depth;

export const useSurfaceSeries = () => useContext(SurfaceContext).series;

/**
 * Restarts the Surface depth ladder for a subtree, as if the subtree were
 * mounted directly inside a depth-0 surface. Used by floating chrome that
 * applies the popover surface treatment via classes rather than by rendering
 * a `<Surface floating>` (e.g. DialogPopup), so that Surfaces nested inside
 * it derive from the overlay base rather than from wherever the overlay was
 * triggered.
 */
export const SurfaceDepthReset = ({
  children,
}: {
  children: React.ReactNode;
}) => (
  <SurfaceContext.Provider value={RESET_SURFACE_CONTEXT}>
    {children}
  </SurfaceContext.Provider>
);

export type SurfaceVariants = Omit<
  VariantProps<typeof surfaceVariants>,
  'depth' | 'accentReset' | 'destructiveInk'
>;

type SurfaceProps<T extends ElementType = 'div'> = {
  as?: T;
  noContainer?: boolean;
} & SurfaceVariants &
  ResponsiveContainerProps &
  Omit<
    React.ComponentPropsWithoutRef<T>,
    | keyof SurfaceVariants
    | keyof ResponsiveContainerProps
    | 'as'
    | 'noContainer'
  >;

/**
 * Surface is a layout component that provides a background and foreground color
 * and allows for spacing to be applied. It is intended to be used as a container
 * to construct hierarchical layouts, and is explicitly designed to support
 * being nested.
 *
 * The visual level is derived from nesting: each Surface renders one step
 * above the Surface it is mounted inside (via context, so portals keep their
 * component-tree position). A named `series` starts a new color ladder at
 * depth 0; descendants inherit that series. Depths beyond the token scale
 * clamp to the deepest token and warn in development. `floating` applies the
 * popover treatment regardless of depth and restarts the default ladder for
 * its children.
 *
 * The derived depth is exposed to descendants as `--surface-depth`.
 *
 * To override the background color, use `bg-*` classes in className:
 * <Surface className="bg-primary text-primary-contrast">
 */
const SurfaceComponent = forwardRef<HTMLDivElement, SurfaceProps>(
  (
    {
      as,
      children,
      spacing,
      shadow,
      section,
      floating,
      series,
      className,
      maxWidth,
      baseSize,
      noContainer = false,
      ...rest
    },
    ref,
  ) => {
    const parentSurface = useContext(SurfaceContext);
    const resolvedSeries = floating
      ? 'default'
      : (series ?? parentSurface.series);
    // Naming a series starts that color ladder rather than carrying a depth
    // from a different visual family into it. This also lets a nested
    // `series="default"` explicitly return to the default ladder.
    const depth = floating || series !== undefined ? 0 : parentSurface.depth;
    const renderedDepth = floating ? 0 : clampDepth(depth);
    const accentReset =
      resolvedSeries === 'default' && parentSurface.series === 'accent';
    // The parent's own depth is one less than the depth that it gives.
    const insideStrongInk = usesStrongInk(
      parentSurface.series,
      parentSurface.depth - 1,
    );
    const destructiveInk = usesStrongInk(resolvedSeries, depth)
      ? 'strong'
      : resolvedSeries === 'default' && insideStrongInk
        ? 'plain'
        : undefined;
    // Children receive the true (unclamped) depth so over-nesting warnings
    // report accurate numbers; clamping applies only at render.
    const childSurface: SurfaceContextValue = floating
      ? RESET_SURFACE_CONTEXT
      : { depth: depth + 1, series: resolvedSeries };

    useEffect(() => {
      // Consumer bundlers replace this Vite environment flag, so the warning
      // (and this whole effect body) is dead-code-eliminated from production
      // builds without requiring Node globals in browser consumers.
      if (import.meta.env.DEV && !floating && depth > MAX_SURFACE_DEPTH) {
        // oxlint-disable-next-line no-console -- dev-only diagnostic, dead-code-eliminated from production builds by the DEV guard above
        console.warn(
          `Surface: nested ${depth} levels deep, which exceeds the surface token scale (0–${MAX_SURFACE_DEPTH}). Rendering with the level-${MAX_SURFACE_DEPTH} tokens. Consider flattening the layout.`,
        );
      }
    }, [depth, floating]);

    const Component = as ?? 'div';
    const surfaceElement = (
      <Component
        ref={ref}
        {...rest}
        className={cx(
          surfaceVariants({
            depth: floating ? undefined : renderedDepth,
            floating,
            series: resolvedSeries,
            accentReset,
            destructiveInk,
            spacing,
            shadow,
            section,
          }),
          className,
        )}
      >
        <SurfaceContext.Provider value={childSurface}>
          {children}
        </SurfaceContext.Provider>
      </Component>
    );

    if (noContainer) {
      return surfaceElement;
    }

    return (
      <ResponsiveContainer maxWidth={maxWidth} baseSize={baseSize}>
        {surfaceElement}
      </ResponsiveContainer>
    );
  },
);

SurfaceComponent.displayName = 'Surface';

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- forwardRef erases the polymorphic `as` generic; this restates the component's own signature with it
const Surface = SurfaceComponent as <T extends ElementType = 'div'>(
  props: SurfaceProps<T> & { ref?: React.Ref<HTMLElement> },
) => React.ReactElement | null;

export default Surface;

export const MotionSurface = motion.create(Surface);
