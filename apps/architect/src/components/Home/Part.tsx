import { type HTMLMotionProps, motion } from 'motion/react';
import { useRef } from 'react';

import { useLeaving } from './useLeaving';

/**
 * A part of the start screen that takes the place of another one, as a child of
 * `AnimatePresence`. Its `variants` come from `useStartScreenMotion`. In the
 * mode `popLayout` its element is found without a ref.
 */
const Part = (props: Omit<HTMLMotionProps<'div'>, 'ref'>) => {
  const part = useRef<HTMLDivElement>(null);
  const leaving = useLeaving(part);
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      exit="exit"
      {...props}
      {...leaving}
      ref={part}
    />
  );
};

export default Part;
