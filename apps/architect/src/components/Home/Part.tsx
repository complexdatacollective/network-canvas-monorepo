import { type HTMLMotionProps, motion } from 'motion/react';
import { useRef } from 'react';

import { useLeaving } from './useLeaving';

/**
 * A part of the start screen that takes the place of another one, as a child of
 * `AnimatePresence`. Its `variants` come from `useStartScreenMotion`.
 */
const Part = (props: Omit<HTMLMotionProps<'div'>, 'ref'>) => {
  const part = useRef<HTMLDivElement>(null);
  const leaving = useLeaving(part);
  return (
    <motion.div
      ref={part}
      initial="hidden"
      animate="visible"
      exit="exit"
      {...props}
      {...leaving}
    />
  );
};

export default Part;
