'use client';

import { MessageSquareText, Minus } from 'lucide-react';
import {
  AnimatePresence,
  motion,
  type PanInfo,
  useMotionValue,
  useTransform,
} from 'motion/react';
import {
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useId,
  useRef,
  useState,
} from 'react';

import { IconButton } from '@codaco/fresco-ui/Button';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { cx } from '@codaco/fresco-ui/utils/cva';

import CornerButton from './CornerButton';
import { morphContents, morphTransition, OPEN_RADIUS } from './morph';
import Prompts from './Prompts';
import { usePrompts } from './Prompts/usePrompts';
import SurfaceBorder from './SurfaceBorder';

// How far, in pixels, a press on the card may move and still be a press.
const DRAG_THRESHOLD = 5;

// Motion's inertia, with a shorter glide than its default, so that a flick
// moves the card across part of the screen, and a stiffer edge, so that a hard
// one does not carry it out of sight before it comes back.
const GLIDE = {
  power: 0.3,
  timeConstant: 300,
  bounceStiffness: 900,
  bounceDamping: 60,
};

type PromptCardProps = {
  /** More of the stage's task, shown below the prompt. */
  children?: ReactNode;
  /**
   * What the prompt is about, shown before it on its first line, as the
   * person being placed on a map.
   */
  subject?: ReactNode;
  /**
   * False keeps the card open, for a stage whose task is in the card, so that
   * minimising it would hide what the participant is working on.
   */
  minimisable?: boolean;
  /**
   * Minimises the card while true, whatever the participant chose, as while a
   * panel covers it. The participant's choice applies again afterwards.
   */
  minimised?: boolean;
  /**
   * Called with the height of the card's contents when it is first shown and
   * whenever that changes, but not when the card is minimised, for a stage
   * that keeps clear of the open card.
   */
  onOpenHeightChange?: (height: number) => void;
};

/**
 * The prompt on a canvas, in a card that floats over it: at the top end in
 * landscape and the top centre in portrait. The participant can drag it, open
 * or minimised, to move it off the people they have placed. When they let go,
 * it glides on with the speed they gave it and stops clear of the bottom row
 * of controls. A button that the drag started on is not pressed.
 *
 * The minimise button overlaps the card's corner, as the close button of the
 * drawer of people does. Minimising morphs the card into a
 * large round button that restores it: one surface shrinks to the button's
 * size while its corners round into a circle, and its text gives way to the
 * button's icon. Its size and corners are animated themselves, not scaled, so
 * the corners stay true throughout. A new prompt restores it, so the new task
 * is always seen.
 */
export default function PromptCard({
  children,
  subject,
  minimisable = true,
  minimised: forcedMinimised = false,
  onOpenHeightChange,
}: PromptCardProps) {
  const { prompt, prompts } = usePrompts();
  const boundsRef = useRef<HTMLDivElement>(null);
  const [minimised, setMinimised] = useState(false);
  const contentId = useId();
  const reduceMotion = usePrefersReducedMotion();
  const morph = morphTransition(reduceMotion);

  // The round button's size, measured from an element with its size class,
  // because the interview's sizes scale with its text.
  const [buttonSize, setButtonSize] = useState(80);
  const measureButtonSize = useCallback((sizer: HTMLElement | null) => {
    if (sizer) setButtonSize(sizer.offsetWidth);
  }, []);

  // As the card closes, its width springs past the button's size by far more
  // than its height does, which would squash the round button. It keeps the
  // button's size instead, and shrinks as a whole by part of the difference.
  const width = useMotionValue<number | string>('auto');
  const scale = useTransform(width, (current) => {
    const missing = 1 - parseFloat(String(current)) / buttonSize;
    return missing > 0 ? 1 - missing / 2 : 1;
  });

  // The contents keep their own size while the card changes shape around them,
  // so this is never a size from part of the way through. The card is never
  // shorter than the button, unless its contents are.
  const [openHeight, setOpenHeight] = useState(Number.POSITIVE_INFINITY);
  const observeContents = useCallback(
    (contents: HTMLElement | null) => {
      if (!contents) return undefined;
      const report = () => {
        setOpenHeight(contents.offsetHeight);
        onOpenHeightChange?.(contents.offsetHeight);
      };
      report();
      const observer = new ResizeObserver(report);
      observer.observe(contents);
      return () => observer.disconnect();
    },
    [onOpenHeightChange],
  );

  // Letting go of a drag that started on a button also clicks that button.
  // The click is stopped if the press moved, going by how far the drag went
  // or, for a drag over within one frame, by where the click is.
  const pressRef = useRef({ x: 0, y: 0, dragged: false });
  const handlePointerDownCapture = ({ clientX, clientY }: PointerEvent) => {
    pressRef.current = { x: clientX, y: clientY, dragged: false };
  };
  const handleClickCapture = (event: MouseEvent) => {
    // A click from the keyboard or assistive technology has no press.
    if (event.detail === 0) return;
    const { x, y, dragged } = pressRef.current;
    const moved = Math.hypot(event.clientX - x, event.clientY - y);
    if (!dragged && moved < DRAG_THRESHOLD) return;
    event.preventDefault();
    event.stopPropagation();
  };

  // Restore for a new prompt. Compared during render rather than in an effect,
  // so the new prompt is never painted inside a minimised card.
  const [shownPromptId, setShownPromptId] = useState(prompt.id);
  if (shownPromptId !== prompt.id) {
    setShownPromptId(prompt.id);
    setMinimised(false);
  }

  const isMinimised = forcedMinimised || (minimisable && minimised);

  // Without pips above it, the prompt's first line is level with the minimise
  // button, which reaches further into the card than its usual padding.
  const promptIsBesideButton = minimisable && prompts.length <= 1;

  // Hiding or showing the instructions unmounts the button that was pressed,
  // so focus moves to the button that replaces it.
  const pendingFocusRef = useRef<'show' | 'hide' | null>(null);
  const focusOnMount =
    (control: 'show' | 'hide') => (element: HTMLButtonElement | null) => {
      if (!element || pendingFocusRef.current !== control) return;
      pendingFocusRef.current = null;
      element.focus();
    };
  return (
    // The area the card can be dragged around in. It ends above the bottom row
    // of controls, which is drawn over the stage and would hide the round
    // button.
    <div
      ref={boundsRef}
      className={cx(
        // In portrait, as on a phone, it is below the row with Exit, which is
        // too narrow to have it beside them.
        '@container pointer-events-none absolute inset-x-4 top-4 bottom-[max(var(--interview-bottom-row-full,0px),--spacing(4))] z-10 flex items-start justify-end portrait:top-[max(var(--interview-top-row,0px),--spacing(4))]',
        !isMinimised && 'portrait:justify-center',
      )}
    >
      <motion.div
        // In portrait it also moves from the centre to the end as it shrinks.
        // This is not the element that changes size, because Motion alters
        // the corners of an element that it moves in this way.
        layout="position"
        transition={{ layout: morph }}
        data-testid={isMinimised ? undefined : 'collapsible-prompts'}
        data-motion-drag-container="prompt-panel"
        className={cx(
          'pointer-events-auto relative shrink-0',
          !isMinimised && 'cursor-move',
        )}
        drag
        dragConstraints={boundsRef}
        dragMomentum={!reduceMotion}
        dragTransition={GLIDE}
        onDrag={(_event: unknown, { offset }: PanInfo) => {
          if (Math.hypot(offset.x, offset.y) >= DRAG_THRESHOLD) {
            pressRef.current.dragged = true;
          }
        }}
        onPointerDownCapture={handlePointerDownCapture}
        onClickCapture={handleClickCapture}
      >
        <MotionSurface
          initial={false}
          style={{
            width,
            scale,
            minWidth: buttonSize,
            minHeight: Math.min(buttonSize, openHeight),
          }}
          animate={
            isMinimised
              ? {
                  width: buttonSize,
                  height: buttonSize,
                  borderRadius: buttonSize / 2,
                }
              : { width: 'auto', height: 'auto', borderRadius: OPEN_RADIUS }
          }
          transition={morph}
          // Its width is limited by its contents alone: a limit here would cut
          // off the spring as the card opens past its size and settles back.
          className="bg-surface/80 relative flex items-start justify-center overflow-visible backdrop-blur-md"
          noContainer
          spacing="none"
          shadow="lg"
        >
          <span
            ref={measureButtonSize}
            aria-hidden
            className="pointer-events-none invisible absolute size-20"
          />
          {/* Clips the contents while the card changes size, but not the button
            on its corner. */}
          <div className="flex size-full min-w-0 items-start justify-center overflow-hidden rounded-[inherit]">
            <AnimatePresence initial={false}>
              {isMinimised ? (
                <motion.div
                  key="minimised"
                  className="absolute inset-0 flex items-center justify-center"
                  {...morphContents('minimised', reduceMotion)}
                >
                  <IconButton
                    variant="text"
                    size="xl"
                    // It keeps its shape while the card springs past its size.
                    className="max-w-none shrink-0 cursor-grab active:cursor-grabbing"
                    icon={<MessageSquareText />}
                    aria-label="Show instructions"
                    lang="en"
                    aria-expanded={false}
                    aria-controls={contentId}
                    ref={focusOnMount('show')}
                    onClick={() => {
                      pendingFocusRef.current = 'hide';
                      setMinimised(false);
                    }}
                    data-testid="prompts-toggle"
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="card"
                  id={contentId}
                  ref={observeContents}
                  className={cx(
                    'flex w-max max-w-[min(var(--container-sm),100cqw)] shrink-0 flex-col items-center gap-4 py-4',
                    promptIsBesideButton ? 'px-10' : 'px-6',
                  )}
                  {...morphContents('open', reduceMotion)}
                >
                  <div className="flex w-full items-start gap-2">
                    {subject}
                    <div className="min-w-0 flex-1 self-center">
                      <Prompts small />
                    </div>
                  </div>
                  {children}
                </motion.div>
              )}
            </AnimatePresence>
            <SurfaceBorder />
          </div>
          <AnimatePresence initial={false}>
            {minimisable && !isMinimised && (
              <CornerButton
                key="hide"
                icon={<Minus />}
                aria-label="Hide instructions"
                lang="en"
                aria-expanded
                aria-controls={contentId}
                ref={focusOnMount('hide')}
                onClick={() => {
                  pendingFocusRef.current = 'show';
                  setMinimised(true);
                }}
                data-testid="prompts-toggle"
              />
            )}
          </AnimatePresence>
        </MotionSurface>
      </motion.div>
    </div>
  );
}
