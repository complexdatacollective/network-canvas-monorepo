'use client';

import { MessageSquareText, Minus } from 'lucide-react';
import { AnimatePresence, motion, type PanInfo } from 'motion/react';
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
import { reduced, springs } from '@codaco/fresco-ui/motion';
import Pips from '@codaco/fresco-ui/Pips';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { cx } from '@codaco/fresco-ui/utils/cva';

import Prompts from './Prompts';
import { usePrompts } from './Prompts/usePrompts';

// The interview theme's `rounded` radius, as a number, so the corners can be
// animated to the round button's.
const OPEN_RADIUS = 32;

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
 * The minimise button is in the card's first row, with the pips, so that the
 * prompt below has the card's whole width. Minimising morphs the card into a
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
  const { prompt, prompts, promptIndex } = usePrompts();
  const boundsRef = useRef<HTMLDivElement>(null);
  const [minimised, setMinimised] = useState(false);
  const contentId = useId();
  const reduceMotion = usePrefersReducedMotion();
  const morph = reduced(springs.heavy, reduceMotion);

  // The round button's size, measured from an element with its size class,
  // because the interview's sizes scale with its text.
  const [buttonSize, setButtonSize] = useState(64);
  const measureButtonSize = useCallback((sizer: HTMLElement | null) => {
    if (sizer) setButtonSize(sizer.offsetWidth);
  }, []);

  // The contents keep their own size while the card changes shape around them,
  // so this is never a size from part of the way through.
  const observeContents = useCallback(
    (contents: HTMLElement | null) => {
      if (!contents || !onOpenHeightChange) return undefined;
      const report = () => onOpenHeightChange(contents.offsetHeight);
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

  // Hiding or showing the instructions unmounts the button that was pressed,
  // so focus moves to the button that replaces it.
  const pendingFocusRef = useRef<'show' | 'hide' | null>(null);
  const focusOnMount =
    (control: 'show' | 'hide') => (element: HTMLButtonElement | null) => {
      if (!element || pendingFocusRef.current !== control) return;
      pendingFocusRef.current = null;
      element.focus();
    };
  // The old contents fade as the surface starts to change shape, staying in
  // its layout meanwhile, so it changes from their size. The prompt appears
  // while the card grows, which uncovers it; the round button's icon waits
  // until the card has nearly shrunk to its size. The surface's size is set as
  // it animates, so neither reflows. The states are named, not targets,
  // because the prompt's own fading containers follow their parent's named
  // states.
  const appear = (delay: number) => ({
    variants: {
      initial: { opacity: 0 },
      animate: {
        opacity: 1,
        transition: reduced({ duration: 0.15, delay }, reduceMotion),
      },
      exit: {
        opacity: 0,
        transition: reduced({ duration: 0.12 }, reduceMotion),
      },
    },
    initial: 'initial',
    animate: 'animate',
    exit: 'exit',
  });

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
      <MotionSurface
        initial={false}
        animate={
          isMinimised
            ? {
                width: buttonSize,
                height: buttonSize,
                borderRadius: buttonSize / 2,
              }
            : { width: 'auto', height: 'auto', borderRadius: OPEN_RADIUS }
        }
        // In portrait it also moves from the centre to the end as it
        // shrinks. Only its position is projected, so nothing is scaled.
        layout="position"
        transition={{ ...morph, layout: morph }}
        data-testid={isMinimised ? undefined : 'collapsible-prompts'}
        data-motion-drag-container="prompt-panel"
        className={cx(
          // Its width is limited by its contents alone: a limit here would cut
          // off the spring as the card opens past its size and settles back.
          'bg-surface/80 pointer-events-auto relative flex shrink-0 items-start justify-center overflow-hidden backdrop-blur-md',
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
        noContainer
        spacing="none"
        shadow="lg"
      >
        <span
          ref={measureButtonSize}
          aria-hidden
          className="pointer-events-none invisible absolute size-16"
        />
        <AnimatePresence initial={false}>
          {isMinimised ? (
            <motion.div
              key="minimised"
              className="absolute inset-0 flex items-center justify-center"
              {...appear(0.2)}
            >
              <IconButton
                variant="text"
                size="lg"
                className="cursor-grab active:cursor-grabbing"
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
                'flex w-max max-w-[min(var(--container-sm),100cqw)] shrink-0 flex-col items-center gap-4 px-6 pb-4',
                minimisable ? 'pt-2' : 'pt-4',
              )}
              {...appear(0.05)}
            >
              <div className="flex w-full flex-col">
                <div className="flex w-full items-start gap-2">
                  {subject}
                  <div className="min-w-0 flex-1 self-center">
                    <Prompts small hidePips={minimisable} />
                  </div>
                </div>
                {minimisable && (
                  // Drawn above the prompt, but after it in the document, so
                  // that a screen reader reaches the prompt first. The columns
                  // beside the pips are equal, which keeps them centred.
                  <div className="order-first -ms-4 -me-4 grid grid-cols-[1fr_auto_1fr] items-center">
                    <div className="text-surface-contrast col-start-2">
                      {prompts.length > 1 && (
                        <Pips
                          count={prompts.length}
                          currentIndex={promptIndex}
                          small
                        />
                      )}
                    </div>
                    <IconButton
                      size="sm"
                      variant="text"
                      // Without the fill that marks an open disclosure: the
                      // card is seen to be open.
                      className="ui-enabled:hover:bg-(--component-text) ui-enabled:hover:text-(--component-bg) col-start-3 justify-self-end aria-expanded:border-transparent aria-expanded:bg-transparent aria-expanded:text-current"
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
                  </div>
                )}
              </div>
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </MotionSurface>
    </div>
  );
}
