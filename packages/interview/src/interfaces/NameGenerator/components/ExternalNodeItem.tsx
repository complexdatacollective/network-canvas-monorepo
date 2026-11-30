'use client';

import { useMemo } from 'react';
import { useSelector } from 'react-redux';

import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import UINode from '@codaco/fresco-ui/Node';
import { entityAttributesProperty, type NcNode } from '@codaco/shared-consts';

import { useCustomShapeSvgs } from '../../../hooks/useCustomShapeSvgs';
import { resolveNodeShape } from '../../../selectors/session';
import { getCodebook } from '../../../store/modules/protocol';
import { NAMELESS_NODE } from '../../Anonymisation/nodeLabel';
import { useNodeLabel } from '../../Anonymisation/useNodeLabel';

type ExternalNodeItemProps = {
  node: NcNode;
  itemProps: ItemProps;
  size?: 'xxs' | 'xs' | 'sm' | 'md' | 'lg';
  /** The item's position in the panel's list, its Node number. */
  nodeNumber?: number;
  onClick?: () => void;
};

export default function ExternalNodeItem({
  node,
  itemProps,
  size,
  nodeNumber,
  onClick,
}: ExternalNodeItemProps) {
  const codebook = useSelector(getCodebook);
  const nodeTypeDefinition = codebook?.node?.[node.type];

  const label = useNodeLabel(
    node,
    nodeNumber === undefined ? {} : { nodeNumber },
  );
  const shapeSvgs = useCustomShapeSvgs();

  const shape = useMemo(
    () =>
      nodeTypeDefinition
        ? resolveNodeShape(
            nodeTypeDefinition,
            node[entityAttributesProperty],
            shapeSvgs,
          )
        : undefined,
    [nodeTypeDefinition, node, shapeSvgs],
  );

  if (!nodeTypeDefinition) return null;

  const color = nodeTypeDefinition.color ?? 'node-color-seq-1';

  return (
    <UINode
      {...itemProps}
      color={color}
      shape={shape}
      label={label}
      {...(label === '' && { ariaLabel: NAMELESS_NODE })}
      size={size}
      // Overriding only when this component was given a handler: assigning
      // `onClick` unconditionally would write `undefined` over the one the
      // collection supplies for selection, silently discarding the tap.
      {...(onClick ? { onClick } : {})}
    />
  );
}
