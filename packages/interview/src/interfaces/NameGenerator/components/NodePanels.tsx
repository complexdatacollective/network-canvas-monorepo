'use client';

import { invariant } from 'es-toolkit';
import { get } from 'es-toolkit/compat';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { type DndStore, useDndStore } from '@codaco/fresco-ui/dnd/dnd';
import type { Panel } from '@codaco/protocol-validation';
import { entityPrimaryKeyProperty, type NcNode } from '@codaco/shared-consts';

import { readDraggedNodes } from '../../../components/dragAndDropProps';
import Panels from '../../../components/Panels';
import { useCurrentStep } from '../../../contexts/CurrentStepContext';
import { writeSucceeded } from '../../../forms/writeSubmissionResult';
import { useStageSelector } from '../../../hooks/useStageSelector';
import { getPanelConfiguration } from '../../../selectors/name-generator';
import {
  deleteNode as deleteNodeAction,
  removeNodeFromPrompt as removeNodeFromPromptAction,
} from '../../../store/modules/session';
import { useAppDispatch } from '../../../store/store';
import { PROMPT_LIST_NODE, panelAcceptsNode } from '../panelAcceptsNode';
import NodePanel from './NodePanel';

/**
 * Configures and renders `NodePanels` according to the protocol config
 */

type NodePanelsProps = {
  /** Whether a person in a panel may not be dragged onto the prompt. */
  isNodeDisabled: (node: NcNode) => boolean;
  onOpenChange?: (isOpen: boolean) => void;
  animationKey?: string | number;
  className?: string;
};

function NodePanels(props: NodePanelsProps) {
  const [panelIndexes, setPanelIndexes] = useState<
    {
      count: number;
      index: Set<string>;
    }[]
  >([]);

  const { isNodeDisabled, onOpenChange, animationKey, className } = props;
  const isDragging = useDndStore((state: DndStore) => state.isDragging);
  const dragItem = useDndStore((state: DndStore) => state.dragItem);

  const panels = useStageSelector(getPanelConfiguration);

  const dispatch = useAppDispatch();
  const { currentStep } = useCurrentStep();

  const removeNodeFromPrompt = useCallback(
    (nodeId: string) =>
      dispatch(removeNodeFromPromptAction({ nodeId, currentStep })),
    [dispatch, currentStep],
  );
  const deleteNode = useCallback(
    (nodeId: string) => dispatch(deleteNodeAction(nodeId)),
    [dispatch],
  );

  // Each resolves whether anyone was taken off the question.
  const createDropHandler = useCallback(
    (dataSource: string) => async (nodes: readonly NcNode[]) => {
      if (dataSource === 'existing') {
        let removed = false;
        for (const node of nodes) {
          removed =
            writeSucceeded(
              await removeNodeFromPrompt(node[entityPrimaryKeyProperty]),
            ) || removed;
        }
        return removed;
      }
      for (const node of nodes) {
        deleteNode(node[entityPrimaryKeyProperty]);
      }
      return true;
    },
    [deleteNode, removeNodeFromPrompt],
  );

  const isPanelEmpty = useCallback(
    (index: number) => {
      const count = get(panelIndexes, [index, 'count'], 0);

      return count === 0;
    },
    [panelIndexes],
  );

  // Whether the panel takes the drag under way, by the same rule as the panel
  // itself (see `NodePanel`), so that a panel opens for exactly the drags
  // that it takes.
  const isPanelCompatible = useCallback(
    (index: number) => {
      if (
        dragItem?.type !== PROMPT_LIST_NODE ||
        panelIndexes.length !== panels?.length
      ) {
        return false;
      }

      const panel = panels[index];

      invariant(panel, `Panel ${index} not found`);

      const panelNodeIds = panelIndexes[index]?.index ?? new Set<string>();
      return readDraggedNodes(dragItem.items).every((node) =>
        panelAcceptsNode(panel.dataSource, panelNodeIds, node),
      );
    },
    [dragItem, panelIndexes, panels],
  );

  const isPanelOpen = useCallback(
    (index: number) => {
      const isCompatible = isPanelCompatible(index);
      const isNotEmpty = !isPanelEmpty(index);
      return isNotEmpty || (isDragging && isCompatible);
    },
    [isDragging, isPanelCompatible, isPanelEmpty],
  );

  const isAnyPanelOpen = useMemo(() => {
    return panels?.some((_panel, index) => isPanelOpen(index)) ?? false;
  }, [isPanelOpen, panels]);

  const prevIsAnyPanelOpen = useRef(isAnyPanelOpen);
  useEffect(() => {
    if (prevIsAnyPanelOpen.current !== isAnyPanelOpen) {
      prevIsAnyPanelOpen.current = isAnyPanelOpen;
      onOpenChange?.(isAnyPanelOpen);
    }
  }, [isAnyPanelOpen, onOpenChange]);

  const handlePanelUpdate = useCallback(
    (index: number) => (displayCount: number, nodeIndex: Set<string>) => {
      // Check if the data has changed
      if (panelIndexes[index]?.count === displayCount) {
        return;
      }

      setPanelIndexes((prev) => {
        const nextPanelIndexes = [...prev];
        nextPanelIndexes[index] = { count: displayCount, index: nodeIndex };
        return nextPanelIndexes;
      });
    },
    [setPanelIndexes, panelIndexes],
  );

  const renderNodePanel = (panel: Panel, index: number) => {
    return (
      <NodePanel
        key={panel.id}
        panelConfig={panel}
        isNodeDisabled={isNodeDisabled}
        panelNumber={index} // Used to calculate highlight
        minimize={!isPanelOpen(index)}
        onDrop={createDropHandler(panel.dataSource)}
        onUpdate={handlePanelUpdate(index)}
        id={`PANEL_NODE_LIST_${index}`}
        animationKey={animationKey}
      />
    );
  };

  if (!panels) {
    return null;
  }

  return (
    <Panels minimize={!isAnyPanelOpen} className={className}>
      {panels.map(renderNodePanel)}
    </Panels>
  );
}

export default NodePanels;
