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
 * from the first node to the second. The line it ends stops 2px inside its
 * base, and its negative end margin lets it overhang the line's end by its own
 * length less those 2px, which puts its tip at the second node's edge.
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
      className="me-[calc(2px-2rem)] size-8 shrink-0 fill-(--edge-color) rtl:-scale-x-100"
    >
      <polygon points="0,0 16,8 0,16" />
    </motion.svg>
  );
}
