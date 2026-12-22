'use client';

import { findIndex } from 'es-toolkit/compat';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';

import Pips from '@codaco/fresco-ui/Pips';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { LocalizedString } from '@codaco/protocol-validation';

import Prompt from './Prompt';

const containerVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { when: 'beforeChildren' as const } },
  exit: { opacity: 0 },
};

type PromptsProps = {
  prompts: readonly { id: string; text: LocalizedString }[];
  currentPromptId?: string;
  className?: string;
  small?: boolean;
  id?: string;
  /** Called once an outgoing prompt has finished leaving. */
  onExitComplete?: () => void;
  /** Leaves out the pips, for a host that places them itself. */
  hidePips?: boolean;
};

/**
 * Displays prompts with navigation pips and animations.
 * Uses aria-live region to announce prompt changes to screen readers.
 */
const Prompts = ({
  currentPromptId = '0',
  prompts,
  className,
  small,
  id,
  onExitComplete,
  hidePips = false,
}: PromptsProps) => {
  const currentIndex = findIndex(
    prompts,
    (prompt) => prompt.id === currentPromptId,
  );

  // Whether the latest change of prompt went back to an earlier one, compared
  // against the prompt shown before it, and held until the prompt changes
  // again.
  const [direction, setDirection] = useState(() => ({
    index: currentIndex,
    backwards: currentIndex < 0,
  }));
  let { backwards } = direction;
  if (direction.index !== currentIndex) {
    backwards = currentIndex < direction.index;
    setDirection({ index: currentIndex, backwards });
  }

  const promptsClasses = cx(
    'text-surface-contrast flex w-full flex-col items-center leading-tight font-normal text-balance',
    // In landscape, a heading at the top of the screen clears the session
    // controls at the top start on both sides, so it stays centred. In
    // portrait there is too little room beside them, so the stage places the
    // heading below them instead.
    !small && 'landscape:px-(--interview-top-start,0px)',
    className,
  );

  return (
    <motion.div
      id={id}
      className={promptsClasses}
      variants={containerVariants}
      // Answers name themselves from this element through aria-labelledby.
      // An <output> keeps that name in browsers, but Playwright's
      // accessible-name computation, which the e2e ARIA snapshots use,
      // drops an <output>'s content there.
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {!hidePips && prompts.length > 1 && (
        <Pips
          count={prompts.length}
          currentIndex={currentIndex}
          small={small}
        />
      )}
      <motion.div variants={containerVariants}>
        <AnimatePresence
          custom={backwards}
          mode="wait"
          initial={false}
          onExitComplete={onExitComplete}
        >
          {prompts.map(
            ({ id: promptId, text }) =>
              currentIndex >= 0 &&
              prompts[currentIndex]?.id === promptId && (
                <Prompt
                  key={promptId}
                  id={promptId}
                  text={text}
                  backwards={backwards}
                  small={small}
                />
              ),
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
};

export default Prompts;
