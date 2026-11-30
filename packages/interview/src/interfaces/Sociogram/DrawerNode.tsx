'use client';

import { useDragSource } from '@codaco/fresco-ui/dnd/dnd';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import { ConnectedMotionNode } from '../../components/ConnectedNode';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';

type DrawerNodeProps = {
  node: NcNode;
  /**
   * The drag type of the person. They can be dragged only when it is given;
   * otherwise they can be tapped.
   */
  itemType?: string;
  onLayoutAnimationComplete?: () => void;
  selected?: boolean;
  /** Called when a person who cannot be dragged is tapped. */
  onClick?: (node: NcNode) => void;
};

function DraggableDrawerNode({
  node,
  itemType,
  onLayoutAnimationComplete,
  selected,
}: Omit<DrawerNodeProps, 'itemType' | 'onClick'> & { itemType: string }) {
  const nodeId = node[entityPrimaryKeyProperty];
  // A drag names the person by the label the drawer shows them with.
  const label = useNodeLabel(node);

  const { dragProps } = useDragSource({
    type: itemType,
    metadata: { ...node, nodeId, id: nodeId },
    announcedName: label,
  });

  return (
    <ConnectedMotionNode
      layout
      onLayoutAnimationComplete={onLayoutAnimationComplete}
      nodeId={nodeId}
      type={node.type}
      {...dragProps}
      size="sm"
      selected={selected}
    />
  );
}

export default function DrawerNode({
  node,
  itemType,
  onLayoutAnimationComplete,
  selected,
  onClick,
}: DrawerNodeProps) {
  if (itemType !== undefined) {
    return (
      <DraggableDrawerNode
        node={node}
        itemType={itemType}
        onLayoutAnimationComplete={onLayoutAnimationComplete}
        selected={selected}
      />
    );
  }

  return (
    <ConnectedMotionNode
      layout
      onLayoutAnimationComplete={onLayoutAnimationComplete}
      nodeId={node[entityPrimaryKeyProperty]}
      type={node.type}
      onClick={onClick ? () => onClick(node) : undefined}
      size="sm"
      selected={selected}
    />
  );
}
