import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { useInlineSettingsOpen } from '@codaco/fresco-ui/form/fields/RichTextEditor';
import { surfaceSpacingVariants } from '@codaco/fresco-ui/layout/Surface';
import { PopoverContent } from '@codaco/fresco-ui/Popover';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import { cx } from '@codaco/fresco-ui/utils/cva';

import { COVERED_PROBE_PROPS, hostClearanceAt } from '../hostBars.ts';

/**
 * Where the heading of a popover opened from a pill is drawn: above what
 * scrolls in it. Undefined outside such a popover; null until the place is
 * drawn.
 */
const HeadingSlot = createContext<HTMLElement | null | undefined>(undefined);

/**
 * The heading of a popover opened from a pill (`PillPopoverContent`), drawn
 * above what scrolls in it, so that it stays in sight however far the
 * content is scrolled. Outside such a popover (the same settings shown in a
 * menu's step), it is drawn where it is.
 */
export function PillPopoverHeading({
  children,
}: Readonly<{ children: ReactNode }>) {
  const slot = useContext(HeadingSlot);
  if (slot === undefined) return children;
  return slot === null ? null : createPortal(children, slot);
}

/** Keeps the focus ring on the pill that the popover opened from. */
function KeepsPillRing({ pill }: Readonly<{ pill: unknown }>) {
  useInlineSettingsOpen(pill);
  return null;
}

type PillPopoverContentProps = Omit<
  ComponentProps<typeof PopoverContent>,
  | 'side'
  | 'align'
  | 'spacing'
  | 'keepsFocus'
  | 'followsContent'
  | 'collisionPadding'
> & {
  /**
   * The side of what opened it that the popover stands on, where it is not
   * below it (`useSideWithRoom`).
   */
  side?: 'left' | 'right' | undefined;
};

type Clearance = ReturnType<typeof hostClearanceAt>;

const sameClearance = (one: Clearance, other: Clearance) =>
  one.top === other.top &&
  one.bottom === other.bottom &&
  one.left === other.left &&
  one.right === other.right;

/**
 * The content of a popover opened from a pill in text (a Label, a dynamic
 * attribute, a function, inline logic) or from the settings button of a
 * form's field: below what opened it, or above it where that leaves more of
 * it in sight, as Base UI measures the room on each side; or on the `side`
 * that it is given.
 * The room is the window, less the host's bars at its top and bottom (a
 * title, the bar that saves the stage), which it keeps clear of as a block's
 * settings did (`hostClearanceAt`). It is never taller than the room on its
 * side: what does not fit scrolls within it, under its heading
 * (`PillPopoverHeading`), which stays in sight. As what is in it grows and
 * shrinks, the popover does so smoothly (`followsContent`). Tab moves round its own
 * controls (`keepsFocus`): past the edges of the popover is the text, which
 * the keyboard goes back to only once the popover closes.
 */
export function PillPopoverContent({
  side,
  className,
  children,
  ...props
}: PillPopoverContentProps) {
  const probeRef = useRef<HTMLSpanElement>(null);
  const [clearance, setClearance] = useState(() => hostClearanceAt(null));
  useLayoutEffect(() => {
    const measure = () => {
      const next = hostClearanceAt(probeRef.current);
      setClearance((current) =>
        sameClearance(current, next) ? current : next,
      );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  const [headingSlot, setHeadingSlot] = useState<HTMLElement | null>(null);

  return (
    <>
      <span ref={probeRef} {...COVERED_PROBE_PROPS} />
      <PopoverContent
        side={side ?? 'bottom'}
        align="start"
        collisionPadding={clearance}
        keepsFocus
        spacing="none"
        followsContent
        className={className}
        {...props}
      >
        <KeepsPillRing pill={props.anchor} />
        <div
          ref={setHeadingSlot}
          data-pill-popover-heading=""
          className={cx(
            surfaceSpacingVariants({ spacing: 'md' }),
            'shrink-0 pb-0 empty:hidden',
          )}
        />
        <ScrollArea
          className="min-h-0"
          // Not a stop of its own: every control in it can be reached, and is
          // scrolled to as it is.
          tabIndex={-1}
          viewportClassName={surfaceSpacingVariants({ spacing: 'md' })}
        >
          <HeadingSlot value={headingSlot}>{children}</HeadingSlot>
        </ScrollArea>
      </PopoverContent>
    </>
  );
}
