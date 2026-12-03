'use client';

import { useDragSource } from '@codaco/fresco-ui/dnd/dnd';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import { ConnectedMotionNode } from '../../components/ConnectedNode';
import type { DragSourceProp } from '../../components/dragAndDropProps';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';

type DrawerNodeProps = {
  node: NcNode;
  /**
   * Makes the person a drag source. Without it, the person can be tapped
   * instead.
   */
  dragSource?: DragSourceProp;
  onLayoutAnimationComplete?: () => void;
  selected?: boolean;
  /** A disabled person is dimmed and can be neither dragged nor tapped. */
  disabled?: boolean;
  /** Called when a person who cannot be dragged is tapped. */
  onClick?: (node: NcNode) => void;
};

function DraggableDrawerNode({
  node,
  dragSource,
  onLayoutAnimationComplete,
  selected,
}: Omit<DrawerNodeProps, 'dragSource' | 'onClick' | 'disabled'> & {
  dragSource: DragSourceProp;
}) {
  const nodeId = node[entityPrimaryKeyProperty];
  // A drag names the person by the label the drawer shows them with.
  const label = useNodeLabel(node);

  const { dragProps } = useDragSource({
    payload: () => ({ type: dragSource.type, items: [node] }),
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
  dragSource,
  onLayoutAnimationComplete,
  selected,
  disabled = false,
  onClick,
}: DrawerNodeProps) {
  if (dragSource !== undefined && !disabled) {
    return (
      <DraggableDrawerNode
        node={node}
        dragSource={dragSource}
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
      onClick={onClick && !disabled ? () => onClick(node) : undefined}
      size="sm"
      selected={selected}
      disabled={disabled}
    />
  );
}
