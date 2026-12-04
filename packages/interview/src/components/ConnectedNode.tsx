'use client';

import { createSelector } from '@reduxjs/toolkit';
import { motion } from 'motion/react';
import type React from 'react';
import { useMemo } from 'react';

import UINode from '@codaco/fresco-ui/Node';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { useCustomShapeSvgs } from '../hooks/useCustomShapeSvgs';
import { useStageSelector } from '../hooks/useStageSelector';
import { NAMELESS_NODE } from '../interfaces/Anonymisation/nodeLabel';
import { useNodeLabel } from '../interfaces/Anonymisation/useNodeLabel';
import { getNetworkNodes, resolveNodeShape } from '../selectors/session';
import { getCodebook } from '../store/modules/protocol';

type ConnectedNodeProps = Omit<
  React.ComponentProps<typeof UINode>,
  'type' | 'shape' | 'color' | 'label'
> & {
  nodeId: NcNode[typeof entityPrimaryKeyProperty];
  type: NcNode['type'];
};

const makeSelectNodeMeta = (
  nodeId: NcNode[typeof entityPrimaryKeyProperty],
  type: NcNode['type'],
) =>
  createSelector(getCodebook, getNetworkNodes, (codebook, nodes) => {
    const nodeTypeDefinition = codebook?.node?.[type];
    const node = nodes.find((n) => n[entityPrimaryKeyProperty] === nodeId);

    // Node or type definition may be missing when a stale selector re-evaluates
    // during React cleanup (Redux notifies synchronously, React unmounts async).
    if (!nodeTypeDefinition || !node) return null;

    const color = nodeTypeDefinition.color ?? 'node-color-seq-1';
    return { nodeTypeDefinition, color, node };
  });

export default function ConnectedNode({
  nodeId,
  type,
  ref,
  ...rest
}: ConnectedNodeProps) {
  const selectNodeMeta = useMemo(
    () => makeSelectNodeMeta(nodeId, type),
    [nodeId, type],
  );

  const nodeMeta = useStageSelector(selectNodeMeta);

  const node = nodeMeta?.node;
  const label = useNodeLabel(node);
  const shapeSvgs = useCustomShapeSvgs();

  const shape = useMemo(
    () =>
      node
        ? resolveNodeShape(
            nodeMeta.nodeTypeDefinition,
            node[entityAttributesProperty],
            shapeSvgs,
          )
        : undefined,
    [nodeMeta, node, shapeSvgs],
  );

  if (!nodeMeta) return null;

  return (
    <UINode
      color={nodeMeta.color}
      shape={shape}
      label={label}
      // A node whose label is blank shows none, and is named in plain words.
      {...(label === '' && { ariaLabel: NAMELESS_NODE })}
      ref={ref}
      {...rest}
    />
  );
}

export const ConnectedMotionNode = motion.create(ConnectedNode);
