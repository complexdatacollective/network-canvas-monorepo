import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import type { Ref } from 'react';

import { useStartScreenMotion } from './useStartScreenMotion';

const Wording = ({
  ref,
  children,
}: {
  ref?: Ref<HTMLSpanElement>;
  children: string;
}) => {
  const isPresent = useIsPresent();
  const { rise } = useStartScreenMotion();
  return (
    <motion.span
      ref={ref}
      aria-hidden={!isPresent || undefined}
      variants={rise()}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="block"
    >
      {children}
    </motion.span>
  );
};

type SwappedTextProps = {
  /** Changes when the wording is replaced, but not when it is translated. */
  version: string;
  children: string;
};

/**
 * Wording that fades out as other wording takes its place. The new wording is
 * read by a screen reader at once. The element around it is `relative`.
 */
const SwappedText = ({ version, children }: SwappedTextProps) => (
  <AnimatePresence mode="popLayout" initial={false}>
    <Wording key={version}>{children}</Wording>
  </AnimatePresence>
);

export default SwappedText;
