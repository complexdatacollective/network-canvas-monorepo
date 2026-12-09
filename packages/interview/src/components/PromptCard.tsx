'use client';

import { MessageSquareText, Minus } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useId,
  useRef,
  useState,
} from 'react';

import { IconButton } from '@codaco/fresco-ui/Button';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { cx } from '@codaco/fresco-ui/utils/cva';

import Prompts from './Prompts';
import { usePrompts } from './Prompts/usePrompts';

// The interview theme's `rounded` radius, as a number, so the corners can be
// animated to the round button's.
const OPEN_RADIUS = 32;

type PromptCardProps = {
  /** The area the participant can drag the card around in. */
  dragConstraints: RefObject<HTMLElement | null>;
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
};

/**
 * The prompt on a canvas, in a card that floats over it: at the top end in
 * landscape and the top centre in portrait. The participant can drag it by any
 * part that is not a button, to move it off the people they have placed.
 *
 * The minimise button is on the same line as the prompt. Minimising morphs
 * the card into a large round button in the top end corner that restores it:
 * one surface shrinks to the button's size while its corners round into a
 * circle, and its text gives way to the button's icon. Its size and corners are animated
 * themselves, not scaled, so the corners stay true throughout. A new prompt
 * restores it, so the new task is always seen.
 */
export default function PromptCard({
  dragConstraints,
  children,
  subject,
  minimisable = true,
  minimised: forcedMinimised = false,
}: PromptCardProps) {
  const { prompt } = usePrompts();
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
  // its layout meanwhile, so it changes from their size; the new ones appear
  // once it has nearly its new shape. The surface's size is set as it
  // animates, so neither reflows. The states are named, not targets, because
  // the prompt's own fading containers follow their parent's named states.
  const appear = {
    variants: {
      initial: { opacity: 0 },
      animate: {
        opacity: 1,
        transition: reduced({ duration: 0.15, delay: 0.2 }, reduceMotion),
      },
      exit: {
        opacity: 0,
        transition: reduced({ duration: 0.12 }, reduceMotion),
      },
    },
    initial: 'initial',
    animate: 'animate',
    exit: 'exit',
  };

  return (
    <div
      className={cx(
        // In portrait, as on a phone, it is below the row with Exit, which is
        // too narrow to have it beside them.
        'pointer-events-none absolute inset-x-4 top-4 z-10 flex justify-end portrait:top-[max(var(--interview-top-row,0px),--spacing(4))]',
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
          'bg-surface/80 pointer-events-auto relative overflow-hidden backdrop-blur-md',
          !isMinimised && 'max-w-sm cursor-move',
        )}
        drag={!isMinimised}
        dragConstraints={dragConstraints}
        dragMomentum={false}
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
              {...appear}
            >
              <IconButton
                variant="text"
                size="lg"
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
              className="flex w-max max-w-sm flex-col items-center gap-4 px-6 py-4"
              {...appear}
            >
              <div className="flex w-full items-start gap-2">
                {subject}
                <div className="min-w-0 flex-1 self-center">
                  <Prompts small />
                </div>
                {minimisable && (
                  <IconButton
                    size="sm"
                    variant="text"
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
              </div>
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </MotionSurface>
    </div>
  );
}
