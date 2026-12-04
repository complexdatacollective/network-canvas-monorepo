'use client';

import { motion } from 'motion/react';
import type { ReactNode } from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import { cx } from '@codaco/fresco-ui/utils/cva';
import type { EdgeColor } from '@codaco/protocol-validation';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import { useNodeLabel } from '../interfaces/Anonymisation/useNodeLabel';
import JoinedPair from '../interfaces/SlidesForm/JoinedPair';
import JoinedSlides from '../interfaces/SlidesForm/JoinedSlides';
import type { Direction } from '../types';
import { edgeColorMap } from '../utils/edgeColorMap';
import Node from './ConnectedNode';

const edgeVariants = {
  hideEdge: { backgroundPosition: 'right bottom' },
  showEdge: { backgroundPosition: 'left bottom' },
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
}: CensusPairCardProps) {
  const intl = useAppIntl();
  const fromLabel = useNodeLabel(fromNode);
  const toLabel = useNodeLabel(toNode);

  return (
    <div className="flex min-h-0 w-full flex-1">
      <JoinedSlides
        index={index}
        direction={direction}
        placement="top"
        header="pair"
        renderHeader={() => (
          <>
            <span id={labelId} className="sr-only">
              {intl.formatList([
                fromLabel ?? 'First item',
                toLabel ?? 'second item',
              ])}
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
                      'mx-[-1.5rem] h-2 w-32 transition-[background] duration-300 ease-out',
                      'bg-[linear-gradient(to_right,var(--edge-color)_50%,transparent_50%)] bg-size-[200%_100%]',
                    )}
                    variants={edgeVariants}
                    initial={false}
                    animate={hasEdge ? 'showEdge' : 'hideEdge'}
                  />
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
