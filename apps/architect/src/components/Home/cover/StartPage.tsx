import { motion, useIsPresent } from 'motion/react';
import { type MouseEvent, type ReactNode, useEffect, useRef } from 'react';

import { StartTurnContext, type Turn } from '../startTurn';
import { useStartScreenMotion } from '../useStartScreenMotion';

/** One width for the header and what is below it, never the window's. */
export const MEASURE = 'mx-auto w-full max-w-[min(90vw,100rem)]';

/** The pages of the start screen. */
export type Page = 'cover' | 'create' | 'templates' | 'open';

type StartPageProps = {
  /** How this page arrives. `AnimatePresence` says how the last one leaves. */
  turn: Turn;
  children: ReactNode;
};

/**
 * One page of the start screen, as large as the window. The sheet of graph
 * paper below the pages stays still. What is on a page leaves one part after
 * another, and what is on the next page follows it in. A page that leaves is
 * out of reach at once, and the page that arrives takes the focus
 * (`useFocusOnArrival`).
 *
 * A click belongs to the page on which its first press landed: the second half
 * of a double click on a button that opens or leaves a page falls on the page
 * that arrives, and does nothing there.
 */
const StartPage = ({ turn, children }: StartPageProps) => {
  const isPresent = useIsPresent();
  const { arrival } = useStartScreenMotion();
  const hasBeenClicked = useRef(false);
  // Also when the page is called back before it has left.
  useEffect(() => {
    if (!isPresent) hasBeenClicked.current = false;
  }, [isPresent]);
  const onClickCapture = (event: MouseEvent) => {
    if (event.detail > 1 && !hasBeenClicked.current) {
      event.preventDefault();
      event.stopPropagation();
    } else {
      hasBeenClicked.current = true;
    }
  };
  return (
    <StartTurnContext value={turn}>
      <motion.div
        inert={!isPresent}
        data-leaving={isPresent ? undefined : ''}
        onClickCapture={onClickCapture}
        variants={arrival}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="@container-size absolute inset-0 overflow-hidden"
      >
        {children}
      </motion.div>
    </StartTurnContext>
  );
};

export default StartPage;
