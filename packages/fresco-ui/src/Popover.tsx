'use client';

import { Popover as BasePopover } from '@base-ui/react/popover';
import { AnimatePresence, motion, type MotionProps } from 'motion/react';
import {
  type ComponentProps,
  type ComponentPropsWithoutRef,
  cloneElement,
  createContext,
  isValidElement,
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useId,
  useRef,
  useState,
} from 'react';

import { ContainerButtonSize } from './ContainerButtonSize';
import { useAnimationsDisabled } from './hooks/useSafeAnimate';
import useSmoothHeight from './hooks/useSmoothHeight';
import Surface, {
  surfaceSpacingVariants,
  type SurfaceVariants,
} from './layout/Surface';
import { popupPresence } from './motion';
import {
  POPOVER_ARROW_CLASS_NAME,
  POPOVER_ARROW_PADDING,
} from './popoverArrow';
import { type PopupSide, usePhysicalSide } from './popupSide';
import { useDrawnOnTopWhenOpened, usePortalContainer } from './PortalContainer';
import { cx } from './utils/cva';

const popupAnimations = {
  spring: popupPresence,
  enter: {
    initial: popupPresence.initial,
    animate: popupPresence.animate,
    transition: popupPresence.transition,
  },
  tooltip: {},
  none: {},
} satisfies Record<string, MotionProps>;

/**
 * How a tooltip fades in. Base UI keeps a closed popup on the page until the
 * animations running on it end, and marks it `data-instant` when a neighbour
 * takes its place. It can end a CSS transition at once but not one of
 * Motion's, which would go on fading in the tooltip that has closed, beside
 * the one that has opened.
 */
const TOOLTIP_TRANSITION =
  'origin-(--transform-origin) transition-[opacity,scale] duration-150 ease-out data-closed:hidden data-instant:transition-none data-starting-style:scale-96 data-starting-style:opacity-0';

type BaseUISharedPopoverContainerProps = Omit<
  ComponentPropsWithoutRef<typeof motion.div>,
  'className' | 'children'
> & {
  /** The popup's Base UI arrow, if it has one. */
  arrow?: ReactNode;
  /** Classes for the surface the content sits on. */
  className?: string;
  spacing?: SurfaceVariants['spacing'];
  shadow?: SurfaceVariants['shadow'];
  /**
   * `enter` animates in and has no closing animation; `tooltip` fades in with
   * CSS and closes at once, even part of the way in; `none` does not animate.
   */
  animation?: keyof typeof popupAnimations;
  /** See `PopoverContent`'s `followsContent`. */
  followsContent?: boolean;
  children?: ReactNode;
};

/**
 * What is in a popup that follows its content: a column that is as high as
 * what is in it, up to the room for the popup, less the popup's border. It
 * has the popup's padding, so that the padding is part of that height. The
 * popup is drawn round it, so the column has its new height at once while the
 * popup is still on its way there.
 */
function FollowedContent({
  spacing,
  children,
}: Readonly<{ spacing: SurfaceVariants['spacing']; children: ReactNode }>) {
  const ref = useRef<HTMLDivElement>(null);
  useSmoothHeight(ref, { settles: true });
  return (
    <div
      ref={ref}
      className={cx(
        surfaceSpacingVariants({ spacing }),
        'flex max-h-[calc(var(--available-height)-2*var(--floating-border-width))] flex-col',
      )}
    >
      {children}
    </div>
  );
}

/**
 * What a Base UI popup renders as: an unstyled layer that Base UI positions
 * and that carries the arrow, around a `Surface` holding the content.
 *
 * The arrow overhangs the popup's edge, so it sits outside the `Surface`.
 * That leaves the `Surface` clipping its content to its rounded corners like
 * every other `Surface`; anything drawn against its edge, such as a scroll
 * fade or a highlighted row, stays inside the curve.
 */
export function BaseUISharedPopoverContainer({
  arrow,
  className,
  spacing = 'xs',
  shadow = 'md',
  animation = 'spring',
  followsContent = false,
  children,
  ...layerProps
}: BaseUISharedPopoverContainerProps) {
  const animationsDisabled = useAnimationsDisabled();
  return (
    <motion.div
      {...popupAnimations[animation]}
      {...layerProps}
      {...(animationsDisabled && { initial: false })}
      // Base UI focuses this layer, so it shares the surface's corners for the
      // focus outline to follow them.
      className={cx(
        'relative rounded',
        animation === 'tooltip' && !animationsDisabled && TOOLTIP_TRANSITION,
      )}
    >
      <Surface
        floating
        noContainer
        spacing={followsContent ? 'none' : spacing}
        shadow={shadow}
        className={cx('max-w-(--available-width)', className)}
      >
        <ContainerButtonSize size="sm">
          {followsContent ? (
            <FollowedContent spacing={spacing}>{children}</FollowedContent>
          ) : (
            children
          )}
        </ContainerButtonSize>
      </Surface>
      {/* After the surface, so the arrow paints over its border. */}
      {arrow}
    </motion.div>
  );
}

type PopoverContextValue = {
  mounted: boolean;
  setMounted: (mounted: boolean) => void;
};

const PopoverContext = createContext<PopoverContextValue | null>(null);

function usePopoverContext() {
  const context = useContext(PopoverContext);
  if (!context) {
    throw new Error('Popover components must be used within a Popover');
  }
  return context;
}

type PopoverProps = ComponentProps<typeof BasePopover.Root> & {
  children: ReactNode;
};

function Popover({
  children,
  defaultOpen = false,
  onOpenChange,
  open,
  ...props
}: PopoverProps) {
  const [mounted, setMounted] = useState(defaultOpen);

  const controlled = open !== undefined;

  const handleOpenChange = (
    nextOpen: boolean,
    event: BasePopover.Root.ChangeEventDetails,
  ) => {
    // The consumer runs first so a `event.cancel()` (e.g. a sticky popover
    // swallowing an outside press) also vetoes this internal mounted mirror —
    // otherwise an uncontrolled popover closes even though Base UI honoured
    // the cancellation.
    onOpenChange?.(nextOpen, event);
    if (!event.isCanceled) setMounted(nextOpen);
  };

  // When open is controlled externally, sync mounted state so
  // PopoverContent renders. base-ui only fires onOpenChange for
  // internal state changes, not when the open prop changes.
  const effectiveOpen = controlled ? open : mounted;
  const effectiveMounted = effectiveOpen;

  return (
    <PopoverContext.Provider value={{ mounted: effectiveMounted, setMounted }}>
      <BasePopover.Root
        {...props}
        open={effectiveOpen}
        onOpenChange={handleOpenChange}
      >
        {children}
      </BasePopover.Root>
    </PopoverContext.Provider>
  );
}

type PopoverTriggerProps = ComponentProps<typeof BasePopover.Trigger> & {
  asChild?: boolean;
};

const isRecordLike = (
  value: unknown,
): value is { displayName?: unknown; name?: unknown } =>
  (typeof value === 'object' || typeof value === 'function') && value !== null;

function isButtonElement(element: React.ReactElement): boolean {
  if (typeof element.type === 'string') {
    return element.type === 'button';
  }
  // Exotic components (memo, forwardRef) are objects at runtime, so read the
  // name properties defensively rather than trusting the declared type.
  const type: unknown = element.type;
  const displayName =
    isRecordLike(type) && typeof type.displayName === 'string'
      ? type.displayName
      : undefined;
  const name =
    isRecordLike(type) && typeof type.name === 'string' ? type.name : '';
  return /button/i.test(displayName ?? name);
}

function PopoverTrigger({
  children,
  asChild,
  nativeButton,
  ...props
}: PopoverTriggerProps) {
  if (asChild && isValidElement<Record<string, unknown>>(children)) {
    // A NAMED FUNCTION EXPRESSION with a lowercase name. Base UI's
    // `warnIfRenderPropLooksLikeComponent` reads `renderFn.name` and
    // warns if the first character is uppercase — to catch people
    // accidentally writing `render={Component}`. An arrow function
    // assigned to `const renderTrigger` inside the `PopoverTrigger`
    // function ends up with a compound `.name` like
    // `PopoverTrigger[renderTrigger]` (depending on the JS engine /
    // Turbopack's function-naming), which starts with `P` and trips
    // the warning. A named function expression forces the `.name`
    // unconditionally, regardless of enclosing scope.
    const renderTriggerFn = function renderTrigger(
      triggerProps: React.HTMLAttributes<Element> & {
        ref?: React.Ref<Element>;
      },
    ) {
      return cloneElement(children, {
        ...triggerProps,
        ...children.props,
      } as Parameters<typeof cloneElement>[1]);
    };

    return (
      <BasePopover.Trigger
        nativeButton={nativeButton ?? isButtonElement(children)}
        render={renderTriggerFn}
        {...props}
      />
    );
  }

  return (
    <BasePopover.Trigger nativeButton={nativeButton} {...props}>
      {children}
    </BasePopover.Trigger>
  );
}

/**
 * How the popup keeps clear of the edges of where it may stand, passed as
 * they are to Base UI's positioner (undefined is Base UI's own default):
 *
 * - `collisionAvoidance`: what the popup does where it does not fit on its
 *   side. Base UI may move it to a side on the other axis, which suits a popup
 *   beside a button and not one under a block as wide as the page.
 * - `collisionPadding`: how far it keeps from the boundary's edges. A popup
 *   that stays open while the page is worked on asks for more, to leave clear
 *   the bars a page keeps along those edges.
 * - `collisionBoundary`: the box it keeps inside, with the padding measured
 *   from its edges. Unless given, the popup's clipping ancestors, which for a
 *   popup portalled to the page's body is the window: a popup over a page
 *   that scrolls inside an app's own frame is given that frame.
 */
type PopoverCollisionProps = Pick<
  ComponentProps<typeof BasePopover.Positioner>,
  'collisionAvoidance' | 'collisionPadding' | 'collisionBoundary'
>;

type PopoverContentProps = Omit<
  ComponentProps<typeof BasePopover.Popup>,
  'className'
> &
  PopoverCollisionProps & {
    className?: string;
    children: ReactNode;
    side?: PopupSide;
    sideOffset?: number;
    showArrow?: boolean;
    keepMounted?: boolean;
    align?: 'start' | 'center' | 'end';
    /**
     * What the popup is placed against, where it has no `PopoverTrigger` or
     * stands against something else: an element, or a box that the caller
     * measures (`getBoundingClientRect`), as Base UI's positioner takes it.
     */
    anchor?: ComponentProps<typeof BasePopover.Positioner>['anchor'];
    /**
     * Padding around the content. The default suits prose and forms; a popup
     * that holds a list of options takes `xs`, as menus and comboboxes do.
     */
    spacing?: SurfaceVariants['spacing'];
    /**
     * Tab and Shift+Tab move round the popup's own controls, from the last
     * back to the first and the other way, and never leave it: Escape, or a
     * press outside it, closes it, and `finalFocus` says where focus goes
     * then. For a popup opened from inside an editor's text. One placed by
     * `anchor` alone (at the caret, at a pill in text) has no
     * `PopoverTrigger` for Base UI to hand focus on to past its edges, so Tab
     * would otherwise leave focus on the page's body with the popup still
     * open.
     */
    keepsFocus?: boolean;
    /**
     * The popup grows and shrinks smoothly as what is in it does, and stops at
     * the height that there is room for: a part of the content that has to
     * scroll from there (a `ScrollArea`) is given `min-h-0`, because the
     * content is laid out as a column. For a popup of settings that open and
     * close while it is up. The popup opens at its own height.
     */
    followsContent?: boolean;
  };

// What Tab can stop on: a control or a box that takes focus, enabled, shown,
// and not hidden from the keyboard.
const TAB_STOP =
  'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex], [contenteditable]:not([contenteditable="false"])';

const tabStopsIn = (popup: HTMLElement): HTMLElement[] =>
  Array.from(popup.querySelectorAll<HTMLElement>(TAB_STOP)).filter(
    (stop) =>
      stop.tabIndex >= 0 &&
      !stop.matches(':disabled') &&
      stop.closest('[inert], [aria-hidden="true"], [hidden]') === null &&
      // Drawn: not in a box that is not displayed or is hidden. (Where the
      // browser cannot tell, as in a test's document, it is counted.)
      (typeof stop.checkVisibility !== 'function' ||
        stop.checkVisibility({ visibilityProperty: true })),
  );

/** Tab inside a popup that `keepsFocus`: round its controls, never out. */
const keepFocusIn = (event: KeyboardEvent<HTMLElement>) => {
  if (
    event.key !== 'Tab' ||
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey
  ) {
    return;
  }
  const popup = event.currentTarget;
  const active = popup.ownerDocument.activeElement;
  // A popup of its own opened from this one (a list) handles its own keys.
  if (active !== popup && !popup.contains(active)) return;
  const stops = tabStopsIn(popup);
  const first = stops.at(0);
  const last = stops.at(-1);
  if (first === undefined || last === undefined) {
    event.preventDefault();
    return;
  }
  if (event.shiftKey ? active === first || active === popup : active === last) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
};

function PopoverContent({
  children,
  side,
  sideOffset = 10,
  showArrow = true,
  keepMounted = true,
  className,
  align = 'center',
  anchor,
  collisionAvoidance,
  collisionPadding,
  collisionBoundary,
  spacing = 'md',
  keepsFocus = false,
  followsContent = false,
  onKeyDown,
  ...props
}: PopoverContentProps) {
  const { mounted } = usePopoverContext();
  const portalContainer = usePortalContainer();
  const physicalSide = usePhysicalSide(side);
  const [portalNode, setPortalNode] = useState<HTMLDivElement | null>(null);
  useDrawnOnTopWhenOpened(mounted, portalNode);

  return (
    <BasePopover.Portal
      ref={setPortalNode}
      container={portalContainer ?? undefined}
      keepMounted={keepMounted}
    >
      <AnimatePresence>
        {mounted && (
          <BasePopover.Positioner
            className="z-3000"
            sideOffset={sideOffset}
            arrowPadding={POPOVER_ARROW_PADDING}
            align={align}
            {...(physicalSide ? { side: physicalSide } : {})}
            {...(anchor ? { anchor } : {})}
            collisionAvoidance={collisionAvoidance}
            collisionPadding={collisionPadding}
            collisionBoundary={collisionBoundary}
          >
            <BasePopover.Popup
              render={
                <BaseUISharedPopoverContainer
                  className={className}
                  spacing={spacing}
                  followsContent={followsContent}
                  arrow={
                    showArrow && (
                      <BasePopover.Arrow className={POPOVER_ARROW_CLASS_NAME}>
                        <ArrowSvg />
                      </BasePopover.Arrow>
                    )
                  }
                />
              }
              {...props}
              onKeyDown={(event, ...rest) => {
                onKeyDown?.(event, ...rest);
                if (keepsFocus) keepFocusIn(event);
              }}
            >
              {children}
            </BasePopover.Popup>
          </BasePopover.Positioner>
        )}
      </AnimatePresence>
    </BasePopover.Portal>
  );
}

/**
 * The popup's heading. Base UI points the popup's `aria-labelledby` at it, so
 * placing one inside `PopoverContent` is what gives the popup (a
 * `role="dialog"`) its accessible name.
 *
 * Every `PopoverContent` needs a name from one of three places: a
 * `PopoverTitle`, an `aria-label`, or an `aria-labelledby` passed to
 * `PopoverContent` itself. Use `render` to draw the title as a `Heading`.
 */
function PopoverTitle(props: ComponentProps<typeof BasePopover.Title>) {
  return <BasePopover.Title {...props} />;
}

/**
 * Describes the popup. Place it inside `PopoverContent`; Base UI then points
 * the popup's `aria-describedby` at it. Use `render` to draw it as a
 * `Paragraph`.
 */
function PopoverDescription(
  props: ComponentProps<typeof BasePopover.Description>,
) {
  return <BasePopover.Description {...props} />;
}

export function ArrowSvg(props: ComponentProps<'svg'>) {
  // Each arrow needs its own clip; useId's punctuation is not safe in `url()`.
  const clipId = `popover-arrow-${useId().replace(/[^\w-]/g, '')}`;
  return (
    // Drawn at 1:1, so the viewBox is in pixels. A 14px point whose legs run
    // straight into the border, with no flat shoulders: the arrow has to fit
    // between a popup's rounded corners, and a one-line tooltip beside its
    // trigger can be a full pill with no straight border at all. y=8 is the
    // border's centre line and y=9 its inner edge. The legs cross y=8 at x=1
    // and x=15 and carry on, and the clip cuts the outline off along y=9: on a
    // straight border the legs end flush with its inner edge, and where the
    // border has already curved a pixel or so inward they still reach it
    // instead of stopping short. The fill covers the border between the legs.
    // The viewBox runs 2px wider than the point either side so the legs'
    // outer edges are not cut off. A size that differs from the viewBox
    // invalidates POPOVER_ARROW_CLASS_NAME's offsets.
    <svg
      aria-hidden="true"
      width="20"
      height="10"
      viewBox="-2 0 20 10"
      fill="none"
      {...props}
    >
      <clipPath id={clipId}>
        <rect x="-2" y="0" width="20" height="9" />
      </clipPath>
      <path
        d="M-0.89 10L6.88 1.78Q8 0.6 9.12 1.78L16.89 10Z"
        className="fill-surface-popover"
      />
      <path
        d="M-0.89 10L6.88 1.78Q8 0.6 9.12 1.78L16.89 10"
        className="stroke-outline"
        fill="none"
        strokeWidth={2}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
        clipPath={`url(#${clipId})`}
      />
    </svg>
  );
}

export {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
};
