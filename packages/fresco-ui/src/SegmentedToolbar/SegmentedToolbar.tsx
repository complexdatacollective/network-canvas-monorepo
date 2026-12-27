'use client';

import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { Toolbar } from '@base-ui/react/toolbar';
import { GripHorizontal, GripVertical } from 'lucide-react';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  type Transition,
  useDragControls,
  useMotionValue,
} from 'motion/react';
import * as React from 'react';
import { useMergeRefs } from 'react-best-merge-refs';
import { flushSync } from 'react-dom';

import { Button, type ButtonProps, IconButton } from '../Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '../DropdownMenu';
import { useAnimationsDisabled } from '../hooks/useSafeAnimate';
import useTokenRadius from '../hooks/useTokenRadius';
import { MotionSurface } from '../layout/Surface';
import { motionItemProps, springs } from '../motion';
import { Popover, PopoverContent, PopoverTrigger } from '../Popover';
import type { PopupSide } from '../popupSide';
import { usePrefersReducedMotion } from '../reducedMotion';
import { squareSizeVariants } from '../styles/controlVariants';
import { Tooltip, TooltipContent, TooltipTrigger } from '../Tooltip';
import { cva, cx } from '../utils/cva';
import {
  isRightToLeft,
  measureHorizontalOverflow,
  measureRestingScrollWidth,
  setHorizontalOverflowVariables,
} from '../utils/horizontalOverflow';

export type SegmentSize = 'sm' | 'md' | 'lg' | 'xl';
export type ToolbarOrientation = 'horizontal' | 'vertical';
export type Position = { x: number; y: number };
export type ToolbarRestPosition = 'start' | 'end';

const TOOLBAR_MOTION_CHILD = Symbol('ToolbarMotionChild');

type MissingToolbarChildRef = {
  readonly __toolbarChildMustDeclareARefProp: unique symbol;
};

/**
 * Registers a custom direct toolbar child for presence/layout animation.
 *
 * Motion's `popLayout` mode injects a ref into each direct child so it can
 * remove that child's DOM element from layout while its exit animation runs.
 * The ref prop is therefore part of this helper's type contract: custom
 * wrappers must declare it and forward it to their single toolbar primitive.
 */
export function defineToolbarChild<C extends React.ElementType>(
  component: C &
    ('ref' extends keyof React.ComponentProps<C>
      ? unknown
      : MissingToolbarChildRef),
): C {
  Object.defineProperty(component, TOOLBAR_MOTION_CHILD, {
    configurable: false,
    enumerable: false,
    value: true,
  });
  return component;
}

type DisabledFocusBehavior = {
  /**
   * Keep the control in the toolbar's roving focus when disabled.
   *
   * A toolbar is a single tab stop, so a control that leaves the roving focus
   * the moment it becomes unavailable drops keyboard focus to `<body>` — which
   * is exactly what happens to every self-disabling command (undo, redo,
   * next/previous, zoom in/out). WAI-ARIA's toolbar pattern therefore
   * recommends keeping disabled items focusable, so that is the default here.
   *
   * Pass `focusableWhenDisabled={false}` for the rare control that must be
   * genuinely unfocusable — e.g. one that is never the focused element when it
   * becomes unavailable and whose presence in the roving focus would only add
   * noise.
   * @default true
   */
  focusableWhenDisabled?: boolean;
};

type ToggleBehavior = {
  /** Required for a button rendered inside `ToolbarToggleGroup`. */
  value?: string;
  pressed?: boolean;
  defaultPressed?: boolean;
  onPressedChange?: Toggle.Props['onPressedChange'];
};

// Motion owns these event names on animated controls. Excluding the native DOM
// variants keeps the public props unambiguous while every other Button prop is
// forwarded to the underlying Fresco control.
type MotionEventConflict =
  | 'onAnimationStart'
  | 'onDrag'
  | 'onDragStart'
  | 'onDragEnd';

type MotionSafeButtonProps = Omit<ButtonProps, MotionEventConflict>;

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

export type ToolbarButtonProps = MotionSafeButtonProps &
  DisabledFocusBehavior &
  ToggleBehavior & {
    ref?: React.Ref<HTMLButtonElement>;
    size?: SegmentSize;
    /**
     * Drawn as its `icon` alone while the toolbar is crowded: while its
     * controls, drawn with their labels, are wider than the room that the
     * toolbar has. The label is then the control's accessible name, and it is
     * shown in a tooltip. A control without an `icon` keeps its label. All of
     * a toolbar's collapsible controls collapse together, but for one that is
     * `last`, which keeps its label until collapsing the others has not made
     * enough room.
     */
    collapsible?: boolean | 'last';
    /**
     * Drawn after the label, and beside the icon while the control is
     * collapsed (`collapsible`): a count, say. Hidden from screen readers:
     * the label says what it shows.
     */
    badge?: React.ReactNode;
    /**
     * An icon drawn after the label, such as the chevron of a button that
     * opens a menu. It is left out while the control is collapsed.
     */
    trailingIcon?: React.ReactNode;
    /**
     * More about the control than its label says, such as why it is
     * unavailable now. Shown in a tooltip, and read as the control's
     * description, so that a keyboard or screen-reader user who reaches it
     * hears it too.
     */
    tooltip?: React.ReactNode;
  };

type FrescoIconButtonProps = DistributiveOmit<
  React.ComponentProps<typeof IconButton>,
  MotionEventConflict
>;

export type ToolbarIconButtonProps = FrescoIconButtonProps &
  DisabledFocusBehavior &
  ToggleBehavior & {
    size?: SegmentSize;
    /** Tooltip content. Pass `false` to suppress the automatic aria-label tooltip. */
    tooltip?: React.ReactNode | false;
    tooltipSide?: PopupSide;
  };

export type ToolbarGroupProps = Omit<
  Toolbar.Group.Props,
  'aria-label' | 'children' | 'className' | 'render'
> & {
  /** Accessible name required by Base UI for each toolbar group. */
  'aria-label': string;
  'children'?: React.ReactNode;
  'className'?: string;
  /**
   * Draws the group's buttons as the parts of one button, as `SplitButton`
   * does: an action, and the button beside it that opens its options.
   * @default false
   */
  'joined'?: boolean;
  'ref'?: React.Ref<HTMLDivElement>;
};

export type ToolbarToggleGroupProps = Omit<
  ToggleGroup.Props,
  'aria-label' | 'children' | 'className' | 'orientation' | 'render'
> & {
  /** Accessible name required for the group of toggle buttons. */
  'aria-label': string;
  'children'?: React.ReactNode;
  'className'?: string;
  /** Defaults to the containing toolbar's orientation. */
  'orientation'?: ToolbarOrientation;
  'ref'?: React.Ref<HTMLDivElement>;
};

export type ToolbarSeparatorProps = Omit<
  Toolbar.Separator.Props,
  'className' | 'orientation' | 'render'
> & {
  className?: string;
  ref?: React.Ref<HTMLDivElement>;
};

type ToolbarOverlayTrigger = React.ReactElement<
  (ToolbarButtonProps | ToolbarIconButtonProps) & {
    ref?: React.Ref<HTMLButtonElement>;
  }
>;

function assignRef<T>(ref: React.Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}

function useMergedButtonRef(
  forwardedRef: React.Ref<HTMLButtonElement> | undefined,
  triggerRef: React.Ref<HTMLButtonElement> | undefined,
) {
  return React.useCallback(
    (button: HTMLButtonElement | null) => {
      assignRef(forwardedRef, button);
      assignRef(triggerRef, button);
    },
    [forwardedRef, triggerRef],
  );
}

export type ToolbarMenuProps = Omit<
  React.ComponentProps<typeof DropdownMenu>,
  'children'
> & {
  /** Animated toolbar control that opens the menu. */
  trigger: ToolbarOverlayTrigger;
  children: React.ReactNode;
  ref?: React.Ref<HTMLButtonElement>;
  /** Props forwarded to Fresco's DropdownMenuContent. */
  contentProps?: Omit<
    React.ComponentProps<typeof DropdownMenuContent>,
    'children'
  >;
};

export type ToolbarPopoverProps = Omit<
  React.ComponentProps<typeof Popover>,
  'children'
> & {
  /** Animated toolbar control that opens the popover. */
  trigger: ToolbarOverlayTrigger;
  children: React.ReactNode;
  ref?: React.Ref<HTMLButtonElement>;
  /**
   * Props forwarded to Fresco's PopoverContent. The popup is named after the
   * trigger's `aria-label` unless `aria-label` or `aria-labelledby` is given
   * here; a trigger with visible text and no `aria-label` needs one of them.
   */
  contentProps?: Omit<React.ComponentProps<typeof PopoverContent>, 'children'>;
};

export type SegmentedToolbarProps = Omit<
  Toolbar.Root.Props,
  'aria-label' | 'children' | 'className' | 'orientation' | 'render'
> & {
  /** Accessible name for the toolbar. */
  'aria-label': string;
  'children'?: React.ReactNode;
  /** @default 'horizontal' */
  'orientation'?: ToolbarOrientation;
  /** @default 'md' */
  'size'?: SegmentSize;
  'className'?: string;
  /** @default false */
  'draggable'?: boolean;
  /** Uncontrolled starting position (only when draggable). */
  'defaultPosition'?: Position;
  /** Controlled position (only when draggable). */
  'position'?: Position;
  'onPositionChange'?: (position: Position) => void;
  /** Optional drag bounds. */
  'dragConstraints'?:
    | React.RefObject<Element | null>
    | { top: number; left: number; right: number; bottom: number };
  /** Accessible name for the drag handle. @default 'Move toolbar' */
  'dragHandleLabel'?: string;
  'restAt'?: ToolbarRestPosition;
  /**
   * Inside a `ToolbarRow`, this toolbar's place in the order in which the
   * toolbars of the row draw their collapsible controls as icons: the
   * toolbars with 1 go first.
   * @default 1
   */
  'collapseOrder'?: number;
};

type ToolbarContextValue = {
  orientation: ToolbarOrientation;
  size: SegmentSize;
  reduceMotion: boolean;
  /**
   * How crowded the toolbar is: from 1 its collapsible controls are drawn as
   * their icons alone, and from 2 so are those that collapse last.
   */
  crowding: number;
};

const ToolbarContext = React.createContext<ToolbarContextValue | null>(null);
const GroupDisabledContext = React.createContext(false);
const ToggleGroupItemContext = React.createContext(false);

function useToolbarContext(componentName: string): ToolbarContextValue {
  const context = React.useContext(ToolbarContext);
  if (!context) {
    throw new Error(
      `${componentName} must be rendered inside SegmentedToolbar.`,
    );
  }
  return context;
}

// Layout only — the pill's surface colour, contrast and border come from
// `Surface`'s `floating` variant.
// While its segments fit, the rounded, layout-animated shell is
// `overflow-visible` in place of Surface's `overflow-clip`, so it does not clip
// focus rings, exiting controls, or a segment's glow. While the lane scrolls
// (`data-overflowing`, set by `useHorizontalOverflow`), the shell clips again,
// so that the lane's edge fades and the segments cut off at the scroll edge
// stay inside its rounded ends.
const rootLayoutVariants = cva({
  base: 'effect-shadow-md flex w-fit max-w-full min-w-0 items-center gap-1 overflow-visible rounded-full p-1.5 has-[>div>[data-overflowing]]:overflow-clip',
  variants: {
    orientation: {
      horizontal: 'flex-row',
      vertical: 'flex-col',
    },
  },
  defaultVariants: { orientation: 'horizontal' },
});

const measureLaneOverflow = (lane: HTMLElement) =>
  measureHorizontalOverflow(lane, {
    scrollWidth: measureRestingScrollWidth(lane),
  });

function useHorizontalOverflow(
  enabled: boolean,
  restAt: ToolbarRestPosition,
  children: React.ReactNode,
) {
  const laneRef = React.useRef<HTMLDivElement>(null);
  const frameRef = React.useRef<HTMLDivElement>(null);
  const laneWidth = React.useRef(-1);
  const pinnedToEnd = React.useRef(true);
  const anchorsToEnd = enabled && restAt === 'end';

  // The lane scrolls, and so clips, only while its segments do not fit. While
  // they fit it lets them paint past its edges, so a segment's focus ring or
  // glow is not cut off by the pill. The 1px allowance absorbs the rounding of
  // the layout boxes, which would otherwise make a lane that fits exactly clip.
  const markOverflowing = React.useCallback(() => {
    const lane = laneRef.current;
    if (!lane) return;
    lane.toggleAttribute(
      'data-overflowing',
      enabled && measureRestingScrollWidth(lane) - lane.clientWidth > 1,
    );
  }, [enabled]);

  const publishOverflow = React.useCallback(() => {
    const lane = laneRef.current;
    const frame = frameRef.current;
    if (!lane || !frame) return;
    if (!enabled) {
      frame.style.removeProperty('--scroll-area-overflow-x-start');
      frame.style.removeProperty('--scroll-area-overflow-x-end');
      return;
    }
    setHorizontalOverflowVariables(frame, measureLaneOverflow(lane));
  }, [enabled]);

  // Chrome can leave a stale overshoot scrollable after a hand-off, so the
  // lane may still hold a scroll position past where its segments end. Whatever
  // it rests at, the offset is clamped to the resting overflow: a lane whose
  // segments fit returns to its start, an over-scrolled one to its true end.
  // Only an end-anchored lane that is still pinned to its end is sent there.
  const settleLane = React.useCallback(() => {
    const lane = laneRef.current;
    if (!lane || !enabled) return;
    const hidden = Math.max(
      0,
      measureRestingScrollWidth(lane) - lane.clientWidth,
    );
    const offset =
      anchorsToEnd && pinnedToEnd.current
        ? hidden
        : Math.min(Math.abs(lane.scrollLeft), hidden);
    const target = isRightToLeft(lane) ? -offset : offset;
    if (lane.scrollLeft !== target) lane.scrollLeft = target;
  }, [enabled, anchorsToEnd]);

  // Re-run when the segments change: adding or removing one changes how far
  // the lane scrolls without resizing the lane, so the observer below never
  // hears of it.
  React.useLayoutEffect(() => {
    markOverflowing();
    settleLane();
    publishOverflow();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `children` is the re-run trigger described above, read through the DOM rather than in the effect
  }, [markOverflowing, settleLane, publishOverflow, children]);

  React.useEffect(() => {
    const lane = laneRef.current;
    if (!lane) return undefined;
    const onScroll = () => {
      pinnedToEnd.current = measureLaneOverflow(lane).inlineEnd <= 1;
      publishOverflow();
    };
    lane.addEventListener('scroll', onScroll, { passive: true });
    const observer =
      typeof ResizeObserver === 'undefined'
        ? undefined
        : new ResizeObserver(() => {
            if (lane.clientWidth !== laneWidth.current) {
              laneWidth.current = lane.clientWidth;
              pinnedToEnd.current = true;
            }
            markOverflowing();
            settleLane();
            publishOverflow();
          });
    observer?.observe(lane);
    return () => {
      lane.removeEventListener('scroll', onScroll);
      observer?.disconnect();
    };
  }, [markOverflowing, settleLane, publishOverflow]);

  return { laneRef, frameRef };
}

/**
 * How far the toolbars inside `scopeRef` have to collapse for their controls
 * to fit: 0 while all of them fit with their labels, and then one more for
 * each set of controls that has to be drawn as icons
 * (`ToolbarButtonProps['collapsible']`, `SegmentedToolbarProps['collapseOrder']`).
 * It stops where the controls fit, or where none that can collapse is left.
 *
 * It is measured with the labels drawn, before anything is painted: as the
 * controls change, and as the size of the toolbars or of the room around them
 * does. The widths are read from the controls' layout boxes
 * (`measureRestingScrollWidth`), which their animations never move.
 */
function useCrowding(
  enabled: boolean,
  scopeRef: React.RefObject<HTMLElement | null>,
  /** The element whose width is the room that the toolbars have. */
  roomOf: (scope: HTMLElement) => HTMLElement | null,
  children: React.ReactNode,
) {
  const [crowding, setCrowding] = React.useState(0);
  const mustCollapse = React.useCallback(() => {
    const scope = scopeRef.current;
    return (
      scope !== null &&
      scope.querySelector(
        '[data-toolbar-collapsible]:not([data-toolbar-collapsed])',
      ) !== null &&
      [...scope.querySelectorAll<HTMLElement>('[data-toolbar-lane]')].some(
        (lane) => measureRestingScrollWidth(lane) > lane.clientWidth + 1,
      )
    );
  }, [scopeRef]);

  // A new set of controls is measured with its labels first.
  const [measuredFor, setMeasuredFor] = React.useState(children);
  if (measuredFor !== children) {
    setMeasuredFor(children);
    setCrowding(0);
  }

  React.useLayoutEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- whether the controls fit is known only once they are drawn, and is measured before they are painted
    if (enabled && mustCollapse()) setCrowding((level) => level + 1);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `children` is a re-run trigger, read through the DOM
  }, [enabled, crowding, mustCollapse, children]);

  React.useEffect(() => {
    const scope = scopeRef.current;
    const room = scope === null ? null : roomOf(scope);
    if (!enabled || !scope || !room || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(() => {
      // Drawn with the labels again, which the layout effect above then
      // measures, all before the browser paints. Where they were drawn
      // already, nothing changes and the effect does not run.
      flushSync(() => setCrowding(0));
      if (mustCollapse()) flushSync(() => setCrowding((level) => level + 1));
    });
    observer.observe(room);
    for (const lane of scope.querySelectorAll('[data-toolbar-lane]')) {
      observer.observe(lane);
    }
    return () => observer.disconnect();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `children` is a re-run trigger: they bring the lanes that are observed
  }, [enabled, scopeRef, roomOf, mustCollapse, children]);

  return crowding;
}

const parentOf = (element: HTMLElement) => element.parentElement;
const itself = (element: HTMLElement) => element;

/** How far the toolbars of a `ToolbarRow` have collapsed. */
const ToolbarRowContext = React.createContext<number | null>(null);

export type ToolbarRowProps = {
  children?: React.ReactNode;
  className?: string;
};

/**
 * A row of horizontal toolbars that share its width. When their controls do
 * not fit beside each other with their labels, the toolbars draw their
 * collapsible controls as icons one toolbar at a time, in the order of their
 * `collapseOrder`, and only as many of them as it takes.
 */
export function ToolbarRow({ children, className }: ToolbarRowProps) {
  const rowRef = React.useRef<HTMLDivElement>(null);
  const crowding = useCrowding(true, rowRef, itself, children);
  return (
    <ToolbarRowContext.Provider value={crowding}>
      <div ref={rowRef} className={cx('flex min-w-0 items-end', className)}>
        {children}
      </div>
    </ToolbarRowContext.Provider>
  );
}

/**
 * Matches Base UI Toolbar.Button's own default: a disabled toolbar control
 * stays in the roving focus and announces its state through `aria-disabled`
 * rather than the native `disabled` attribute, so becoming unavailable never
 * ejects keyboard focus from the toolbar. `focusableWhenDisabled={false}`
 * opts a control back into native `disabled` semantics.
 */
type DisabledAwareButtonProps = MotionSafeButtonProps &
  DisabledFocusBehavior & { ref?: React.Ref<HTMLButtonElement> };

/**
 * Activation guard for the `aria-disabled` branch.
 *
 * `aria-disabled` is an ANNOUNCEMENT, not a behaviour: unlike the native
 * `disabled` attribute it does not stop a pointer activating the control. Base
 * UI suppresses the keyboard path (`useFocusableWhenDisabled` preventDefaults
 * non-Tab keydown) and its own toggle path, but a raw `onClick` reaching the
 * rendered element through `mergeProps` is chained, not blocked — Base UI's own
 * docs say event handlers returned by those functions are not automatically
 * prevented.
 *
 * So the moment this component stopped emitting native `disabled`, every
 * caller's `onClick` became reachable on a disabled control. That is not a
 * cosmetic gap: `disabled` was load-bearing as a re-entrancy guard (Architect's
 * Download and Save-to-source buttons hold no flag of their own) and as a range
 * guard (Narrative's preset arrows compute `activePreset - 1` unclamped, so a
 * click at index 0 unmounts the whole preset toolbar).
 *
 * Swallowing the click keeps the accessibility win — focus stays in the roving
 * toolbar and the state is announced — without making `disabled` advisory.
 */
const swallowActivation = (event: React.MouseEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

function DisabledAwareButton({
  ref,
  disabled,
  focusableWhenDisabled = true,
  'aria-disabled': ariaDisabled,
  ...props
}: DisabledAwareButtonProps) {
  const isDisabled =
    disabled === true || ariaDisabled === true || ariaDisabled === 'true';

  if (focusableWhenDisabled) {
    return (
      <Button
        ref={ref}
        {...props}
        aria-disabled={isDisabled || undefined}
        onClick={isDisabled ? swallowActivation : props.onClick}
      />
    );
  }

  return <Button ref={ref} {...props} disabled={isDisabled || undefined} />;
}

type DisabledAwareIconButtonProps = FrescoIconButtonProps &
  DisabledFocusBehavior;

function DisabledAwareIconButton({
  ref,
  disabled,
  focusableWhenDisabled = true,
  'aria-disabled': ariaDisabled,
  ...props
}: DisabledAwareIconButtonProps) {
  const isDisabled =
    disabled === true || ariaDisabled === true || ariaDisabled === 'true';

  if (focusableWhenDisabled) {
    // See `swallowActivation`: `aria-disabled` announces but does not prevent,
    // so the caller's `onClick` must be withheld or `disabled` becomes advisory.
    return (
      <IconButton
        ref={ref}
        {...props}
        aria-disabled={isDisabled || undefined}
        onClick={isDisabled ? swallowActivation : props.onClick}
      />
    );
  }

  return <IconButton ref={ref} {...props} disabled={isDisabled || undefined} />;
}

const MotionToolbarButtonControl = motion.create(DisabledAwareButton);
const MotionToolbarIconButtonControl = motion.create(DisabledAwareIconButton);

type ToolbarControlBehavior = ToggleBehavior & DisabledFocusBehavior;

function useToolbarControlBehavior({
  disabled,
  focusableWhenDisabled = true,
  value,
  pressed,
  defaultPressed,
  onPressedChange,
}: ToolbarControlBehavior & { disabled?: boolean }) {
  const inheritedDisabled = React.useContext(GroupDisabledContext);
  const inToggleGroup = React.useContext(ToggleGroupItemContext);
  const isUncontrollable = pressed !== undefined && !onPressedChange;
  const effectiveDisabled =
    disabled === true || inheritedDisabled || isUncontrollable;
  const isToggle =
    inToggleGroup ||
    value !== undefined ||
    pressed !== undefined ||
    defaultPressed !== undefined ||
    onPressedChange !== undefined;

  if (inToggleGroup && value === undefined) {
    throw new Error(
      'ToolbarButton and ToolbarIconButton require a value inside ToolbarToggleGroup.',
    );
  }

  return {
    defaultPressed,
    effectiveDisabled,
    focusableWhenDisabled,
    isToggle,
    onPressedChange,
    pressed,
    value,
  };
}

function renderToolbarControl(
  control: React.ReactElement,
  behavior: ReturnType<typeof useToolbarControlBehavior>,
) {
  const renderedControl = behavior.isToggle ? (
    <Toggle
      value={behavior.value}
      pressed={behavior.pressed}
      defaultPressed={behavior.defaultPressed}
      onPressedChange={behavior.onPressedChange}
      disabled={behavior.effectiveDisabled}
      render={control}
    />
  ) : (
    control
  );

  return (
    <Toolbar.Button
      disabled={behavior.effectiveDisabled}
      focusableWhenDisabled={behavior.focusableWhenDisabled}
      render={renderedControl}
    />
  );
}

export function ToolbarButton({
  ref,
  className,
  disabled,
  focusableWhenDisabled = true,
  value,
  pressed,
  defaultPressed,
  onPressedChange,
  size: sizeProp,
  variant = 'text',
  collapsible = false,
  badge,
  trailingIcon,
  tooltip,
  children,
  ...props
}: ToolbarButtonProps) {
  const descriptionId = React.useId();
  const { orientation, size, reduceMotion, crowding } =
    useToolbarContext('ToolbarButton');
  const behavior = useToolbarControlBehavior({
    disabled,
    focusableWhenDisabled,
    value,
    pressed,
    defaultPressed,
    onPressedChange,
  });
  const resolvedSize = sizeProp ?? size;
  const canCollapse = collapsible !== false && props.icon !== undefined;
  const collapsed = canCollapse && crowding >= (collapsible === 'last' ? 2 : 1);

  const control = renderToolbarControl(
    <MotionToolbarButtonControl
      ref={ref}
      {...motionItemProps(reduceMotion)}
      {...props}
      aria-describedby={
        tooltip === undefined ? props['aria-describedby'] : descriptionId
      }
      data-toolbar-collapsible={canCollapse || undefined}
      data-toolbar-collapsed={collapsed || undefined}
      disabled={behavior.effectiveDisabled}
      focusableWhenDisabled={focusableWhenDisabled}
      size={resolvedSize}
      variant={variant}
      className={cx(
        'shrink-0 rounded-full',
        collapsed &&
          (badge === undefined
            ? cx(
                'justify-center p-0!',
                squareSizeVariants({ size: resolvedSize }),
              )
            : 'justify-center px-3!'),
        className,
      )}
    >
      {collapsed ? <span className="sr-only">{children}</span> : children}
      {badge !== undefined && <span aria-hidden>{badge}</span>}
      {!collapsed && trailingIcon}
      {/* The description only: a hidden element is left out of the name. */}
      {tooltip !== undefined && (
        <span hidden id={descriptionId}>
          {tooltip}
        </span>
      )}
    </MotionToolbarButtonControl>,
    behavior,
  );
  if (!canCollapse && tooltip === undefined) return control;

  // The tooltip is there whether or not it has anything to show: a control
  // that collapses keeps its element, and with it focus and whatever it is the
  // trigger of.
  return (
    <Tooltip disabled={!collapsed && tooltip === undefined}>
      <TooltipTrigger render={control} />
      <TooltipContent
        side={orientation === 'vertical' ? 'inline-end' : undefined}
      >
        {collapsed && tooltip !== undefined ? (
          <span className="flex flex-col gap-0.5">
            <span className="font-heading font-bold">{children}</span>
            <span>{tooltip}</span>
          </span>
        ) : (
          (tooltip ?? children)
        )}
      </TooltipContent>
    </Tooltip>
  );
}

export function ToolbarIconButton({
  ref,
  className,
  disabled,
  focusableWhenDisabled = true,
  value,
  pressed,
  defaultPressed,
  onPressedChange,
  size: sizeProp,
  variant = 'text',
  tooltip,
  tooltipSide,
  ...props
}: ToolbarIconButtonProps) {
  const { orientation, size, reduceMotion } =
    useToolbarContext('ToolbarIconButton');
  const behavior = useToolbarControlBehavior({
    disabled,
    focusableWhenDisabled,
    value,
    pressed,
    defaultPressed,
    onPressedChange,
  });
  const control = renderToolbarControl(
    <MotionToolbarIconButtonControl
      ref={ref}
      {...motionItemProps(reduceMotion)}
      {...props}
      disabled={behavior.effectiveDisabled}
      focusableWhenDisabled={focusableWhenDisabled}
      size={sizeProp ?? size}
      variant={variant}
      className={cx('shrink-0', className)}
    />,
    behavior,
  );
  const automaticTooltip =
    'aria-label' in props ? props['aria-label'] : undefined;
  const tooltipContent =
    tooltip === false ? undefined : (tooltip ?? automaticTooltip);

  if (!tooltipContent) return control;

  return (
    <Tooltip>
      <TooltipTrigger render={control} />
      <TooltipContent
        side={
          tooltipSide ?? (orientation === 'vertical' ? 'inline-end' : undefined)
        }
      >
        {tooltipContent}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * Composes an animated toolbar control with Fresco's accessible dropdown menu.
 * The popup defaults to the right of a vertical toolbar and below a horizontal
 * toolbar, while callers can override the side through `contentProps`.
 */
export function ToolbarMenu({
  ref,
  trigger,
  children,
  contentProps,
  ...props
}: ToolbarMenuProps) {
  const { orientation } = useToolbarContext('ToolbarMenu');
  const mergedRef = useMergedButtonRef(ref, trigger.props.ref);
  const triggerWithRef = React.cloneElement(trigger, { ref: mergedRef });

  return (
    <DropdownMenu {...props}>
      <DropdownMenuTrigger render={triggerWithRef} />
      <DropdownMenuContent
        {...contentProps}
        // It opens over the toolbar, which casts its own shadow; a stronger
        // one keeps it reading as the higher surface.
        className={cx('shadow-(--effect-shadow-lg)', contentProps?.className)}
        side={
          contentProps?.side ??
          (orientation === 'vertical' ? 'inline-end' : 'bottom')
        }
      >
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Composes an animated toolbar control with Fresco's accessible popover.
 * The popup defaults to the right of a vertical toolbar and below a horizontal
 * toolbar, while callers can override the side through `contentProps`.
 */
export function ToolbarPopover({
  ref,
  trigger,
  children,
  contentProps,
  ...props
}: ToolbarPopoverProps) {
  const { orientation } = useToolbarContext('ToolbarPopover');
  const mergedRef = useMergedButtonRef(ref, trigger.props.ref);
  const triggerWithRef = React.cloneElement(trigger, { ref: mergedRef });
  // The popup is a `role="dialog"`, which needs a name. An icon-only toolbar
  // button already carries the one that says what it opens, so the popup
  // reuses it.
  const triggerLabel = trigger.props['aria-label'];

  return (
    <Popover {...props}>
      <PopoverTrigger render={triggerWithRef} />
      <PopoverContent
        aria-label={typeof triggerLabel === 'string' ? triggerLabel : undefined}
        {...contentProps}
        // It opens over the toolbar, which casts its own shadow; a stronger
        // one keeps it reading as the higher surface.
        className={cx('shadow-(--effect-shadow-lg)', contentProps?.className)}
        side={
          contentProps?.side ??
          (orientation === 'vertical' ? 'inline-end' : 'bottom')
        }
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}

function AnimatedChildren({ children }: { children?: React.ReactNode }) {
  const motionChildren = React.Children.toArray(children);

  for (const child of motionChildren) {
    const component = React.isValidElement(child) ? child.type : null;
    const isObjectLike =
      typeof component === 'function' ||
      (typeof component === 'object' && component !== null);

    if (
      !isObjectLike ||
      Reflect.get(component, TOOLBAR_MOTION_CHILD) !== true
    ) {
      throw new Error(
        'SegmentedToolbar only accepts its Toolbar* components as direct children. Custom wrappers must declare and forward a ref, then be registered with defineToolbarChild().',
      );
    }
  }

  return (
    <AnimatePresence initial={false} mode="popLayout">
      {motionChildren}
    </AnimatePresence>
  );
}

export function ToolbarGroup({
  ref,
  children,
  className,
  disabled = false,
  joined = false,
  ...props
}: ToolbarGroupProps) {
  const { orientation, reduceMotion } = useToolbarContext('ToolbarGroup');
  const inheritedDisabled = React.useContext(GroupDisabledContext);
  const effectiveDisabled = inheritedDisabled || disabled;

  return (
    <Toolbar.Group
      ref={ref}
      {...props}
      disabled={effectiveDisabled}
      render={
        <motion.div
          {...motionItemProps(reduceMotion)}
          className={cx(
            'relative flex items-center gap-1',
            orientation === 'vertical' && 'flex-col',
            joined &&
              'gap-[0.16em] [&>button]:relative [&>button]:focus-visible:z-10 [&>button:not(:first-of-type)]:rounded-s-none [&>button:not(:last-of-type)]:rounded-e-none',
            className,
          )}
        />
      }
    >
      <GroupDisabledContext.Provider value={effectiveDisabled}>
        <AnimatedChildren>{children}</AnimatedChildren>
      </GroupDisabledContext.Provider>
    </Toolbar.Group>
  );
}

export function ToolbarToggleGroup({
  ref,
  children,
  className,
  disabled = false,
  orientation: orientationProp,
  value,
  onValueChange,
  ...props
}: ToolbarToggleGroupProps) {
  const { orientation, reduceMotion } = useToolbarContext('ToolbarToggleGroup');
  const inheritedDisabled = React.useContext(GroupDisabledContext);
  const isUncontrollable = value !== undefined && !onValueChange;
  const effectiveDisabled = inheritedDisabled || disabled || isUncontrollable;

  return (
    <ToggleGroup
      ref={ref}
      {...props}
      value={value}
      onValueChange={onValueChange}
      disabled={effectiveDisabled}
      orientation={orientationProp ?? orientation}
      render={
        <motion.div
          {...motionItemProps(reduceMotion)}
          className={cx(
            'relative flex items-center gap-1',
            (orientationProp ?? orientation) === 'vertical' && 'flex-col',
            className,
          )}
        />
      }
    >
      <GroupDisabledContext.Provider value={effectiveDisabled}>
        <ToggleGroupItemContext.Provider value>
          <AnimatedChildren>{children}</AnimatedChildren>
        </ToggleGroupItemContext.Provider>
      </GroupDisabledContext.Provider>
    </ToggleGroup>
  );
}

export function ToolbarSeparator({
  ref,
  className,
  ...props
}: ToolbarSeparatorProps) {
  const { orientation, reduceMotion } = useToolbarContext('ToolbarSeparator');
  const separatorOrientation =
    orientation === 'horizontal' ? 'vertical' : 'horizontal';

  return (
    <Toolbar.Separator
      ref={ref}
      {...props}
      orientation={separatorOrientation}
      render={
        <motion.div
          {...motionItemProps(reduceMotion)}
          className={cx(
            'shrink-0 rounded-full bg-current/20',
            orientation === 'horizontal' ? 'mx-1 h-6 w-px' : 'my-1 h-px w-6',
            className,
          )}
        />
      }
    />
  );
}

// `AnimatedChildren` checks this registry at runtime, while
// `defineToolbarChild` checks at compile time that every registered component
// exposes the React 19 ref prop required by Motion's `popLayout` mode.
defineToolbarChild(ToolbarButton);
defineToolbarChild(ToolbarIconButton);
defineToolbarChild(ToolbarMenu);
defineToolbarChild(ToolbarPopover);
defineToolbarChild(ToolbarGroup);
defineToolbarChild(ToolbarToggleGroup);
defineToolbarChild(ToolbarSeparator);

const NUDGE_STEP = 8;

const dragHandleSizes: Record<SegmentSize, string> = {
  sm: 'p-1 [&_svg]:size-4',
  md: 'p-1.5 [&_svg]:size-5',
  lg: 'p-2 [&_svg]:size-6',
  xl: 'p-2.5 [&_svg]:size-7',
};

/**
 * The drag handle sits outside role="toolbar" so its arrow keys move the
 * complete toolbar rather than competing with the toolbar's roving focus.
 */
function DragHandle({
  label,
  orientation,
  size,
  onPointerDown,
  onNudge,
}: {
  label: string;
  orientation: ToolbarOrientation;
  size: SegmentSize;
  onPointerDown: (event: React.PointerEvent) => void;
  onNudge: (delta: Position, handle: HTMLButtonElement) => void;
}) {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const deltas: Record<string, Position> = {
      ArrowLeft: { x: -NUDGE_STEP, y: 0 },
      ArrowRight: { x: NUDGE_STEP, y: 0 },
      ArrowUp: { x: 0, y: -NUDGE_STEP },
      ArrowDown: { x: 0, y: NUDGE_STEP },
    };
    const delta = deltas[event.key];
    if (!delta) return;
    event.preventDefault();
    onNudge(delta, event.currentTarget);
  };

  return (
    <button
      type="button"
      aria-label={label}
      lang="en"
      onPointerDown={onPointerDown}
      onKeyDown={handleKeyDown}
      className={cx(
        'inline-flex shrink-0 cursor-grab touch-none items-center justify-center self-center',
        'focusable rounded-full text-current/40 active:cursor-grabbing',
        dragHandleSizes[size],
      )}
    >
      <span aria-hidden className="contents">
        {orientation === 'horizontal' ? <GripVertical /> : <GripHorizontal />}
      </span>
    </button>
  );
}

export function SegmentedToolbar({
  children,
  orientation = 'horizontal',
  size = 'md',
  draggable = false,
  defaultPosition,
  position,
  onPositionChange,
  dragConstraints,
  dragHandleLabel,
  restAt = 'start',
  collapseOrder = 1,
  className,
  disabled = false,
  ref,
  ...props
}: SegmentedToolbarProps) {
  // With animations off, segments appear and move at once, as they do for
  // reduced motion, so a segment is drawn whole on the frame it appears.
  const animationsDisabled = useAnimationsDisabled();
  const reduceMotion =
    (usePrefersReducedMotion() ?? false) || animationsDisabled;
  const layoutGroupId = React.useId();
  const dragControls = useDragControls();
  // The pill's corners follow its segments' `rounded-full` at every size.
  // Motion scale-corrects only a numeric radius while the surface changes
  // size, so the class's resolved value is handed to `style` as well.
  const surfaceRef = React.useRef<HTMLDivElement>(null);
  const borderRadius = useTokenRadius(surfaceRef);
  const [announcement, setAnnouncement] = React.useState('');
  const x = useMotionValue(position?.x ?? defaultPosition?.x ?? 0);
  const y = useMotionValue(position?.y ?? defaultPosition?.y ?? 0);

  React.useEffect(() => {
    if (position) {
      x.set(position.x);
      y.set(position.y);
    }
  }, [position, x, y]);

  // Pointer dragging delegates reference constraints to Motion, but keyboard
  // nudges bypass that path. Measure the constraint and toolbar rectangles to
  // recover the allowed motion-value offsets. An oversized element inverts the
  // raw edges; sorting each pair turns that into a pannable range instead of
  // making every arrow press jump to one extreme.
  const nudgeLimits = (
    handle: HTMLButtonElement,
  ): { left: number; right: number; top: number; bottom: number } | null => {
    if (!dragConstraints) return null;
    if (!('current' in dragConstraints)) return dragConstraints;
    const container = dragConstraints.current;
    const surface = handle.parentElement;
    if (!container || !surface) return null;
    const containerRect = container.getBoundingClientRect();
    const surfaceRect = surface.getBoundingClientRect();
    const rawLeft = containerRect.left - (surfaceRect.left - x.get());
    const rawRight = containerRect.right - (surfaceRect.right - x.get());
    const rawTop = containerRect.top - (surfaceRect.top - y.get());
    const rawBottom = containerRect.bottom - (surfaceRect.bottom - y.get());
    return {
      left: Math.min(rawLeft, rawRight),
      right: Math.max(rawLeft, rawRight),
      top: Math.min(rawTop, rawBottom),
      bottom: Math.max(rawTop, rawBottom),
    };
  };

  const handleNudge = (delta: Position, handle: HTMLButtonElement) => {
    const next = { x: x.get() + delta.x, y: y.get() + delta.y };
    const limits = nudgeLimits(handle);
    if (limits) {
      next.x = Math.min(Math.max(next.x, limits.left), limits.right);
      next.y = Math.min(Math.max(next.y, limits.top), limits.bottom);
    }
    x.set(next.x);
    y.set(next.y);
    onPositionChange?.(next);
    setAnnouncement(
      `Toolbar moved to ${Math.round(next.x)}, ${Math.round(next.y)}`,
    );
  };

  const { laneRef, frameRef } = useHorizontalOverflow(
    orientation === 'horizontal',
    restAt,
    children,
  );
  const rowCrowding = React.useContext(ToolbarRowContext);
  const ownCrowding = useCrowding(
    orientation === 'horizontal' && rowCrowding === null,
    surfaceRef,
    parentOf,
    children,
  );
  const crowding =
    rowCrowding === null
      ? ownCrowding
      : Math.max(0, rowCrowding - collapseOrder + 1);

  const context = React.useMemo<ToolbarContextValue>(
    () => ({ orientation, size, reduceMotion, crowding }),
    [orientation, reduceMotion, size, crowding],
  );
  const laneRefs = useMergeRefs({ laneRef, ref });

  const innerToolbar = (
    <ToolbarContext.Provider value={context}>
      <div
        ref={frameRef}
        className={cx(
          'relative flex min-w-0',
          orientation === 'horizontal' && 'scroll-area-viewport-x m-[-5px]',
        )}
      >
        <Toolbar.Root
          {...props}
          data-toolbar-lane=""
          ref={laneRefs}
          disabled={disabled}
          orientation={orientation}
          className={cx(
            'relative flex min-w-0 items-center gap-1',
            orientation === 'vertical'
              ? 'flex-col'
              : // The horizontal lane scrolls so that segments which do not fit
                // stay reachable (`data-overflowing`, set by
                // `useHorizontalOverflow`). While they fit it does not clip at
                // all. While it scrolls it keeps 5px of headroom, because a
                // non-`visible` `overflow-x` clips the other axis too and would
                // otherwise slice the focus ring off every segment.
                //
                // It scrolls WITHOUT scrollbar chrome, because the only thing
                // that reliably paints one is the toolbar's own motion. Swapping
                // the segments pins each departing control at its old coordinates
                // with `position: absolute` (AnimatePresence `popLayout`) and
                // writes layout-projection transforms on the ones that stay, so
                // `scrollWidth` runs some 80px past `clientWidth` for the length
                // of every hand-off. Left to `auto`, that overshoot flashes a
                // scrollbar across the pill — and where the platform reserves
                // space for one, grows it 15px taller mid-animation — to
                // advertise content that was never out of reach. Genuine
                // overflow still scrolls by wheel, by touch, and by the
                // toolbar's roving focus.
                //
                // Nor does the overshoot reliably end with the hand-off. The
                // segments are composited for their `filter` animation, and
                // Chrome can apply the transform resets that follow without
                // recomputing the lane's scrollable overflow, so `scrollWidth`
                // keeps the overshoot after everything has settled. The rest
                // position and the edge fades are therefore measured from the
                // segments' layout boxes (`measureRestingScrollWidth`), which
                // transforms never move, rather than from `scrollWidth`.
                'scrollbar-none overflow-visible p-[5px] data-overflowing:overflow-x-auto data-overflowing:overscroll-x-contain [&::-webkit-scrollbar]:hidden',
          )}
        >
          <GroupDisabledContext.Provider value={disabled}>
            <AnimatedChildren>{children}</AnimatedChildren>
          </GroupDisabledContext.Provider>
        </Toolbar.Root>
      </div>
    </ToolbarContext.Provider>
  );

  const surfaceTransition: Transition = reduceMotion
    ? { duration: 0 }
    : { layout: springs.snap };

  if (!draggable) {
    return (
      <LayoutGroup id={layoutGroupId} inherit={false}>
        <MotionSurface
          floating
          shadow="none"
          spacing="none"
          noContainer
          layout
          ref={surfaceRef}
          style={{ borderRadius }}
          transition={surfaceTransition}
          className={cx(rootLayoutVariants({ orientation }), className)}
        >
          {innerToolbar}
        </MotionSurface>
      </LayoutGroup>
    );
  }

  return (
    <LayoutGroup id={layoutGroupId} inherit={false}>
      <MotionSurface
        data-motion-drag-container="segmented-toolbar"
        floating
        shadow="none"
        spacing="none"
        noContainer
        layout="size"
        drag
        dragListener={false}
        dragControls={dragControls}
        dragMomentum={false}
        dragConstraints={dragConstraints}
        onDragEnd={() => onPositionChange?.({ x: x.get(), y: y.get() })}
        ref={surfaceRef}
        style={{ x, y, borderRadius }}
        transition={surfaceTransition}
        className={cx(rootLayoutVariants({ orientation }), className)}
      >
        <DragHandle
          label={dragHandleLabel ?? 'Move toolbar'}
          orientation={orientation}
          size={size}
          onPointerDown={(event) => dragControls.start(event)}
          onNudge={handleNudge}
        />
        {innerToolbar}
        <output aria-live="polite" className="sr-only" lang="en">
          {announcement}
        </output>
      </MotionSurface>
    </LayoutGroup>
  );
}
