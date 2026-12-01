import { motion } from 'motion/react';
import type { ComponentProps } from 'react';

/**
 * Screen-reader-only English for a directed pair: the arrowhead it describes
 * has no wording of its own in the protocol.
 */
export const pairDirectionLabel = (
  fromLabel: string | undefined,
  toLabel: string | undefined,
) => `From ${fromLabel ?? 'the first item'} to ${toLabel ?? 'the second item'}`;

/**
 * The arrowhead at the end of the line between a pair's two nodes, pointing
 * from the first node to the second. It sits at the end of a line that runs
 * 1.5rem under the second node, so its end margin of the same width puts its
 * tip at that node's edge.
 */
export default function PairArrowhead(
  props: Pick<
    ComponentProps<typeof motion.svg>,
    'initial' | 'animate' | 'exit'
  >,
) {
  return (
    <motion.svg
      {...props}
      aria-hidden
      data-pair-arrowhead
      viewBox="0 0 16 16"
      className="me-6 size-8 shrink-0 fill-(--edge-color) rtl:-scale-x-100"
    >
      <polygon points="0,0 16,8 0,16" />
    </motion.svg>
  );
}
