'use client';

import { motion } from 'motion/react';
import type { ReactNode } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { springs } from '@codaco/fresco-ui/motion';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { EdgeColor } from '@codaco/protocol-validation';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import { useNodeLabel } from '../interfaces/Anonymisation/useNodeLabel';
import { edgeColorMap } from '../utils/edgeColorMap';
import Node from './ConnectedNode';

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

const cardVariants = {
  initial: { opacity: 0, y: '10%' },
  animate: {
    opacity: 1,
    y: '0%',
    transition: { ...springs.pop, delay: 0.15 },
  },
};

/**
 * The card for a census question about a pair: the two people, the
 * connection between them and the answers below them. It grows with the
 * answers, and stays in place as the pairs change inside it.
 */
export function PairCard({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 w-full flex-1 items-center justify-center">
      <MotionSurface
        noContainer
        spacing="lg"
        shadow="lg"
        className="flex max-w-4xl flex-col items-center gap-8"
        variants={cardVariants}
        initial="initial"
        animate="animate"
      >
        {children}
      </MotionSurface>
    </div>
  );
}

const edgeVariants = {
  hideEdge: { backgroundPosition: 'right bottom' },
  showEdge: { backgroundPosition: 'left bottom' },
};

type PairProps = {
  fromNode: NcNode | undefined;
  toNode: NcNode | undefined;
  edgeColor: EdgeColor;
  hasEdge?: boolean | null;
  animateForwards?: boolean;
  /** DOM id applied to a visually-hidden element describing the pair, for `aria-labelledby` consumers. */
  labelId?: string;
};

export default function Pair({
  fromNode,
  toNode,
  edgeColor,
  hasEdge = false,
  animateForwards = true,
  labelId,
}: PairProps) {
  const intl = useAppIntl();
  const fromLabel = useNodeLabel(fromNode);
  const toLabel = useNodeLabel(toNode);

  if (!fromNode || !toNode) {
    return null;
  }

  return (
    <motion.div
      custom={animateForwards}
      variants={pairVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex w-md max-w-full items-center"
    >
      {labelId && (
        <span id={labelId} className="sr-only">
          {intl.formatList([
            fromLabel ?? 'First item',
            toLabel ?? 'second item',
          ])}
        </span>
      )}
      <Node nodeId={fromNode[entityPrimaryKeyProperty]} type={fromNode.type} />
      <motion.div
        className={cx(
          edgeColorMap[edgeColor],
          'mx-[-1.5rem] h-2 w-full transition-[background] duration-300 ease-out',
          'bg-[linear-gradient(to_right,var(--edge-color)_50%,transparent_50%)] bg-size-[200%_100%]',
        )}
        variants={edgeVariants}
        initial="hideEdge"
        animate={!hasEdge ? 'hideEdge' : 'showEdge'}
      />
      <Node nodeId={toNode[entityPrimaryKeyProperty]} type={toNode.type} />
    </motion.div>
  );
}
