'use client';

import { AnimatePresence, motion } from 'motion/react';
import type { ReactNode } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { exitTween, reduced, springs } from '@codaco/fresco-ui/motion';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { EdgeColor } from '@codaco/protocol-validation';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import { useNodeLabel } from '../interfaces/Anonymisation/useNodeLabel';
import JoinedPair from '../interfaces/SlidesForm/JoinedPair';
import JoinedSlides from '../interfaces/SlidesForm/JoinedSlides';
import type { Direction } from '../types';
import { edgeColorMap } from '../utils/edgeColorMap';
import Node from './ConnectedNode';
import PairArrowhead, { pairDirectionLabel } from './PairArrowhead';

// The line grows from the first node, which is on the right in a
// right-to-left interview, so the positions are custom properties the `rtl:`
// variant flips. Motion reads them from the element's computed style.
const edgeVariants = {
  hideEdge: { backgroundPosition: 'var(--pair-edge-hidden)' },
  showEdge: { backgroundPosition: 'var(--pair-edge-shown)' },
};

const person = (node: NcNode | undefined) =>
  node
    ? {
        id: node[entityPrimaryKeyProperty],
        content: (
          <Node nodeId={node[entityPrimaryKeyProperty]} type={node.type} />
        ),
      }
    : null;

type CensusPairCardProps = {
  /** Which pair is asked about, unique within the stage. */
  index: number;
  /** Which way the last change went; null until there has been one. */
  direction: Direction | null;
  fromNode: NcNode | undefined;
  toNode: NcNode | undefined;
  edgeColor: EdgeColor;
  /** Whether the two are connected; the connection is drawn when they are. */
  hasEdge: boolean | null;
  /** DOM id of a visually hidden element naming the pair, for `aria-labelledby`. */
  labelId: string;
  /** The answers about the pair on screen. */
  children: ReactNode;
  /**
   * Set for a directed edge type: the question is about a connection from
   * the first node to the second, shown by an arrowhead at the second.
   */
  edgeDirection?: 'forward';
};

/**
 * The card for a census question about a pair: the answers in a card, with
 * the two people and the connection between them joined to its top edge, as
 * the per-connection forms show them (see JoinedSlides). The card and the
 * answers stay where they are as the pairs change above them.
 */
export default function CensusPairCard({
  index,
  direction,
  fromNode,
  toNode,
  edgeColor,
  hasEdge,
  labelId,
  children,
  edgeDirection,
}: CensusPairCardProps) {
  const intl = useAppIntl();
  const reduceMotion = usePrefersReducedMotion();
  const fromLabel = useNodeLabel(fromNode);
  const toLabel = useNodeLabel(toNode);
  const directed = edgeDirection === 'forward';
  // A node whose Label gives no text has an empty label.
  const pairLabel = directed
    ? pairDirectionLabel(fromLabel || undefined, toLabel || undefined)
    : intl.formatList([fromLabel || 'First item', toLabel || 'second item']);

  return (
    <div className="flex min-h-0 w-full flex-1">
      <JoinedSlides
        index={index}
        direction={direction}
        placement="top"
        header="pair"
        renderHeader={() => (
          <>
            <span
              id={labelId}
              className="sr-only"
              lang={directed ? 'en' : undefined}
            >
              {pairLabel}
            </span>
            <JoinedPair
              from={person(fromNode)}
              to={person(toNode)}
              connection={{
                id: String(index),
                content: (
                  <motion.div
                    className={cx(
                      edgeColorMap[edgeColor],
                      'ms-[-1.5rem] flex h-2 items-center justify-end transition-[background] duration-300 ease-out',
                      // The nodes stay 5rem apart. A directed line ends 2px
                      // inside the base of its 2rem arrowhead, which ends at
                      // the second node's edge, so the line never shows
                      // through the head or reaches the node.
                      directed
                        ? 'me-[calc(2rem-2px)] w-[calc(4.5rem+2px)]'
                        : 'me-[-1.5rem] w-32',
                      '[--pair-edge-hidden:right_bottom] [--pair-edge-shown:left_bottom] rtl:[--pair-edge-hidden:left_bottom] rtl:[--pair-edge-shown:right_bottom]',
                      'bg-[linear-gradient(to_right,var(--edge-color)_50%,transparent_50%)] bg-size-[200%_100%] rtl:bg-[linear-gradient(to_left,var(--edge-color)_50%,transparent_50%)]',
                    )}
                    variants={edgeVariants}
                    initial={false}
                    animate={hasEdge ? 'showEdge' : 'hideEdge'}
                    data-pair-edge
                  >
                    {/* The arrowhead is the end of the drawn line, so it shows
                        only with the line, and arrives as the line reaches
                        it. */}
                    <AnimatePresence>
                      {directed && hasEdge && (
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
                ),
              }}
            />
          </>
        )}
        renderAnswers={() => (
          <div className="flex justify-center">{children}</div>
        )}
        onSettled={() => undefined}
      />
    </div>
  );
}
