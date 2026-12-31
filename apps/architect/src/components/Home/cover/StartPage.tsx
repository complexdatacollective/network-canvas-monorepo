import { motion, useIsPresent } from 'motion/react';
import { type MouseEvent, type ReactNode, useState } from 'react';

import { StartTurnContext, type Turn } from '../startTurn';
import { useStartScreenMotion } from '../useStartScreenMotion';

/** One width for the header and what is below it, never the window's. */
export const MEASURE = 'mx-auto w-full max-w-[min(90vw,100rem)]';

type StartPageProps = {
  /** How this page arrives. `AnimatePresence` says how the last one leaves. */
  turn: Turn;
  children: ReactNode;
};

/**
 * One page of the start screen, as large as the window. A page that leaves is out
 * of reach at once, and the page that arrives takes the focus
 * (`useFocusOnArrival`).
 */
const StartPage = ({ turn, children }: StartPageProps) => {
  const isPresent = useIsPresent();
  const { arrival } = useStartScreenMotion();
  // The second half of a double click on a button that opens or leaves a page
  // falls on the page that arrives, and must do nothing there.
  const [hasBeenClicked, setHasBeenClicked] = useState(false);
  // The page can be called back before it has left, and then arrives again.
  if (!isPresent && hasBeenClicked) setHasBeenClicked(false);
  const onClickCapture = (event: MouseEvent) => {
    if (event.detail > 1 && !hasBeenClicked) {
      event.preventDefault();
      event.stopPropagation();
    } else {
      setHasBeenClicked(true);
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
