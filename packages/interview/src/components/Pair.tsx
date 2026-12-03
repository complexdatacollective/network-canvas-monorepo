'use client';

import { AnimatePresence, motion } from 'motion/react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { exitTween, reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { EdgeColor } from '@codaco/protocol-validation';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import { useNodeLabel } from '../interfaces/Anonymisation/useNodeLabel';
import { edgeColorMap } from '../utils/edgeColorMap';
import Node from './ConnectedNode';
import PairArrowhead, { pairDirectionLabel } from './PairArrowhead';

const pairVariants = {
  initial: (isForwards: boolean) => ({
    y: isForwards ? '100%' : '-100%',
    opacity: 0,
  }),
  animate: {
    y: '0%',
    opacity: 1,
    transition: {
      ...springs.settle,
      when: 'beforeChildren' as const,
    },
  },
  exit: (isForwards: boolean) => ({
    y: isForwards ? '-100%' : '100%',
    opacity: 0,
    transition: {
      ...springs.settle,
      when: 'afterChildren' as const,
    },
  }),
};

// The line grows from the first node, which is on the right in a
// right-to-left interview, so the positions are custom properties the `rtl:`
// variant flips. Motion reads them from the element's computed style.
const edgeVariants = {
  hideEdge: { backgroundPosition: 'var(--pair-edge-hidden)' },
  showEdge: { backgroundPosition: 'var(--pair-edge-shown)' },
};

type PairProps = {
  fromNode: NcNode | undefined;
  toNode: NcNode | undefined;
  edgeColor: EdgeColor;
  hasEdge?: boolean | null;
  animateForwards?: boolean;
  /** DOM id applied to a visually-hidden element describing the pair, for `aria-labelledby` consumers. */
  labelId?: string;
  /**
   * Set for a directed edge type: the question is about a connection from
   * the first node to the second, shown by an arrowhead at the second.
   */
  direction?: 'forward';
};

export default function Pair({
  fromNode,
  toNode,
  edgeColor,
  hasEdge = false,
  animateForwards = true,
  labelId,
  direction,
}: PairProps) {
  const intl = useAppIntl();
  const reduceMotion = usePrefersReducedMotion();
  const fromLabel = useNodeLabel(fromNode);
  const toLabel = useNodeLabel(toNode);

  if (!fromNode || !toNode) {
    return null;
  }

  const pairLabel =
    direction === 'forward'
      ? pairDirectionLabel(fromLabel, toLabel)
      : intl.formatList([fromLabel ?? 'First item', toLabel ?? 'second item']);

  return (
    <motion.div
      custom={animateForwards}
      variants={pairVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex w-md items-center"
    >
      {labelId && (
        <span
          id={labelId}
          className="sr-only"
          lang={direction === 'forward' ? 'en' : undefined}
        >
          {pairLabel}
        </span>
      )}
      <Node nodeId={fromNode[entityPrimaryKeyProperty]} type={fromNode.type} />
      <motion.div
        className={cx(
          edgeColorMap[edgeColor],
          'ms-[-1.5rem] flex h-2 w-full items-center justify-end transition-[background] duration-300 ease-out',
          // A directed line ends 2px inside the base of its arrowhead, which
          // is 2rem long and ends at the second node's edge, so the line never
          // shows through the head or reaches the node.
          direction === 'forward' ? 'me-[calc(2rem-2px)]' : 'me-[-1.5rem]',
          '[--pair-edge-hidden:right_bottom] [--pair-edge-shown:left_bottom] rtl:[--pair-edge-hidden:left_bottom] rtl:[--pair-edge-shown:right_bottom]',
          'bg-[linear-gradient(to_right,var(--edge-color)_50%,transparent_50%)] bg-size-[200%_100%] rtl:bg-[linear-gradient(to_left,var(--edge-color)_50%,transparent_50%)]',
        )}
        variants={edgeVariants}
        initial="hideEdge"
        animate={!hasEdge ? 'hideEdge' : 'showEdge'}
        data-pair-edge
      >
        {/* The arrowhead is the end of the drawn line, so it shows only with
            the line, and arrives as the line reaches it. */}
        <AnimatePresence>
          {direction === 'forward' && hasEdge && (
            <PairArrowhead
              initial={{ opacity: 0 }}
              animate={{
                opacity: 1,
                transition: reduced(
                  { ...springs.snap, delay: 0.15 },
                  reduceMotion,
                ),
              }}
              exit={{
                opacity: 0,
                transition: reduced(exitTween, reduceMotion),
              }}
            />
          )}
        </AnimatePresence>
      </motion.div>
      <Node nodeId={toNode[entityPrimaryKeyProperty]} type={toNode.type} />
    </motion.div>
  );
}
