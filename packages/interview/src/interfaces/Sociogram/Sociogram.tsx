'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAccessibilityAnnouncements } from '@codaco/fresco-ui/dnd/useAccessibilityAnnouncements';
import Node from '@codaco/fresco-ui/Node';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { elapsedMs } from '../../analytics/elapsed';
import { useTrack } from '../../analytics/useTrack';
import Canvas from '../../canvas/Canvas';
import StageBackground from '../../canvas/StageBackground';
import { useAutoLayout } from '../../canvas/useAutoLayout';
import { createCanvasStore, useCanvasStore } from '../../canvas/useCanvasStore';
import NodeDrawer from '../../components/NodeDrawer';
import { usePrompts } from '../../components/Prompts/usePrompts';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import { writeSucceeded } from '../../forms/writeSubmissionResult';
import { useNodeMeasurement } from '../../hooks/useNodeMeasurement';
import useSortedNodeList from '../../hooks/useSortedNodeList';
import { useStageSelector } from '../../hooks/useStageSelector';
import {
  getEdges,
  getPlacedNodes,
  getUnplacedNodes,
} from '../../selectors/canvas';
import {
  getNetworkNodesForType,
  getPromptSortOrder,
} from '../../selectors/session';
import { useLoopingInteractionSound } from '../../sounds/InteractionSounds';
import type { AttributePatch } from '../../store/entityAttributePatch';
import {
  toggleEdge,
  toggleNodeAttributes,
  updateNode,
} from '../../store/modules/session';
import { useAppDispatch } from '../../store/store';
import type { StageProps } from '../../types';
import { useCachedOutcomes } from '../Anonymisation/useDecryptionScope';
import { useNodeLabeller } from '../Anonymisation/useNodeLabel';
import CollapsablePrompts from './CollapsablePrompts';
import SimulationPanel from './SimulationPanel';

type SociogramProps = StageProps<'Sociogram'>;

// DnD item type registered while dragging an already-placed node, so the
// unplaced-node drawer can accept it back.
const PLACED_NODE_ITEM_TYPE = 'PLACED_NODE';
const PLACED_NODE_DRAG_SOURCE = { type: PLACED_NODE_ITEM_TYPE };
const UNPLACED_NODE_DRAG_SOURCE = { type: 'UNPOSITIONED_NODE' };

export function unplaceNodeAttributePatch(
  layoutVariable: string,
): AttributePatch {
  return { set: {}, unset: [layoutVariable] };
}

const Sociogram = (stageProps: SociogramProps) => {
  const { stage } = stageProps;
  const { prompt } = usePrompts<(typeof stage.prompts)[number]>();
  const dispatch = useAppDispatch();
  const { announce } = useAccessibilityAnnouncements();

  const interfaceRef = useRef<HTMLDivElement>(null);

  // Behaviour Configuration
  const createEdge = prompt.edges?.create ?? null;
  const allowHighlighting = prompt.highlight?.allowHighlighting ?? false;

  // Display Properties
  const layoutVariable = prompt.layout.layoutVariable;
  // `variable` alone drives highlight display — a display-only highlight sets
  // it with allowHighlighting off, which only gates the tap-to-toggle branch.
  const highlightAttribute = prompt.highlight?.variable;
  const layoutMode: 'AUTOMATIC' | 'MANUAL' = stage.behaviours?.automaticLayout
    ? 'AUTOMATIC'
    : 'MANUAL';

  // Background Configuration
  const stageBackground = stage.background;

  const { currentStep } = useCurrentStep();
  const track = useTrack();
  const allNodes = useStageSelector(getNetworkNodesForType);
  const placedNodes = useStageSelector(getPlacedNodes);
  const unplacedNodes = useStageSelector(getUnplacedNodes);
  const sortOrder = useStageSelector(getPromptSortOrder);
  const sortedUnplacedNodes = useSortedNodeList(unplacedNodes, sortOrder);

  const canvasNodes = layoutMode === 'AUTOMATIC' ? allNodes : placedNodes;
  const edges = useStageSelector(getEdges);

  // Zustand store for real-time positions
  const [store] = useState(() => createCanvasStore());

  // Measure the rendered node size off-screen so the layout's collision radius
  // tracks the live `--theme-root-size` scaling. A size="sm" Node matches the
  // on-canvas nodes; the returned measurementContainer is rendered INSIDE the
  // interface div below so it inherits --theme-root-size from the Shell.
  const { nodeWidth, measurementContainer } = useNodeMeasurement({
    component: <Node size="sm" />,
  });

  // Sync positions from Redux when nodes or layout variable change.
  // In automatic mode, only initialize new nodes — the simulation owns positions.
  useEffect(() => {
    if (layoutMode === 'AUTOMATIC') {
      store.getState().syncNewFromNodes(canvasNodes, layoutVariable);
    } else {
      store.getState().syncFromNodes(canvasNodes, layoutVariable);
    }
  }, [canvasNodes, layoutVariable, store, layoutMode]);

  // Force simulation (only active in AUTOMATIC mode). Continuous, user-toggleable,
  // and persists settled positions back to Redux.
  const simulation = useAutoLayout({
    enabled: layoutMode === 'AUTOMATIC',
    nodes: canvasNodes,
    edges,
    store,
    nodeRadius: nodeWidth / 2,
    layoutVariable,
    groupVariable: '',
    persist: true,
    dispatch,
    currentStep,
    runMode: 'continuous',
    mockLayout: 'grid',
  });

  // Re-emit the legacy useForceSimulation analytics by observing isRunning
  // transitions: false->true is a run start, true->false is a settle.
  const wasRunningRef = useRef(false);
  const simStartedAtRef = useRef<number | null>(null);
  useEffect(() => {
    const wasRunning = wasRunningRef.current;
    if (simulation.isRunning && !wasRunning) {
      simStartedAtRef.current = Date.now();
      track('simulation_started', {
        node_count: canvasNodes.length,
        edge_count: edges.length,
      });
    } else if (!simulation.isRunning && wasRunning) {
      track('simulation_finished', {
        duration_ms:
          simStartedAtRef.current !== null
            ? elapsedMs(simStartedAtRef.current)
            : 0,
        node_count: canvasNodes.length,
        edge_count: edges.length,
      });
      simStartedAtRef.current = null;
    }
    wasRunningRef.current = simulation.isRunning;
  }, [simulation.isRunning, canvasNodes.length, edges.length, track]);

  const selectedNodeId = useCanvasStore(store, (state) => state.selectedNodeId);

  // While a node waits to be connected to the next one tapped, a sound loops.
  // It stops with the selection, and with this prompt when the next one does
  // not connect nodes.
  useLoopingInteractionSound(
    'node-linking-mode',
    createEdge !== null && selectedNodeId !== null,
  );

  // Handle node selection (for edge creation and highlighting).
  // Reads selectedNodeId directly from the store to avoid closure staleness —
  // this callback is invoked from a DOM-level pointerup handler (useCanvasDrag)
  // which may capture an outdated closure between clicks.
  const handleNodeSelect = useCallback(
    (nodeId: string) => {
      if (createEdge) {
        const currentSelectedNodeId = store.getState().selectedNodeId;
        if (currentSelectedNodeId === null) {
          store.getState().selectNode(nodeId);
        } else if (currentSelectedNodeId === nodeId) {
          store.getState().selectNode(null);
        } else {
          void dispatch(
            toggleEdge({
              from: currentSelectedNodeId,
              to: nodeId,
              type: createEdge,
              currentStep,
            }),
          );
          store.getState().selectNode(null);
        }
      } else if (allowHighlighting && highlightAttribute) {
        const node = canvasNodes.find(
          (n) => n[entityPrimaryKeyProperty] === nodeId,
        );
        if (node) {
          const currentValue =
            node[entityAttributesProperty][highlightAttribute];
          track(currentValue ? 'node_deselected' : 'node_selected', {
            node_id: nodeId,
          });
          void dispatch(
            toggleNodeAttributes({
              nodeId,
              attributePatch: {
                set: { [highlightAttribute]: !currentValue },
                unset: [],
              },
            }),
          );
        }
      }
    },
    [
      createEdge,
      store,
      dispatch,
      allowHighlighting,
      highlightAttribute,
      canvasNodes,
      track,
      currentStep,
    ],
  );

  // Picking a node up and putting it down on the canvas, or in the drawer, are
  // heard through the drag and drop layer (see InteractionSoundsProvider),
  // once each handler below resolves that its position was stored: a
  // keyboard nudge moves the node a small step without a drag, and the
  // layout's own moves are not the participant's, so neither is heard. The
  // position itself is an ordinary update, which makes no sound of its own.

  // Handle drag end: sync single position to Redux
  const handleNodeDragEnd = useCallback(
    (nodeId: string, position: { x: number; y: number }) => {
      if (layoutMode === 'MANUAL') {
        track('node_repositioned', { node_id: nodeId });
      }
      return dispatch(
        updateNode({
          nodeId,
          attributePatch: {
            set: {
              [layoutVariable]: { x: position.x, y: position.y },
            },
            unset: [],
          },
          currentStep,
        }),
      ).then(writeSucceeded);
    },
    [dispatch, layoutVariable, currentStep, layoutMode, track],
  );

  // Handle drop from drawer to canvas (first placement of an unplaced node)
  const handleDrop = useCallback(
    (nodeId: string, position: { x: number; y: number }) => {
      if (layoutMode === 'MANUAL') {
        track('node_initial_positioned', { node_id: nodeId });
      }
      store.getState().setPosition(nodeId, position);
      return dispatch(
        updateNode({
          nodeId,
          attributePatch: {
            set: {
              [layoutVariable]: { x: position.x, y: position.y },
            },
            unset: [],
          },
          currentStep,
        }),
      ).then(writeSucceeded);
    },
    [store, dispatch, layoutVariable, currentStep, layoutMode, track],
  );

  // Reads each label as its node shows it when the node is unplaced: the
  // decrypted name once it is readable, never anything derived from it
  // otherwise.
  const labelNode = useNodeLabeller(useCachedOutcomes());

  // Unplace a node: clearing the layout variable returns it to the drawer.
  // Reached by dragging a placed node onto the drawer, or by pressing
  // Delete/Backspace on a focused node.
  const handleUnplaceNode = useCallback(
    (nodeId: string) => {
      const node = allNodes.find((n) => n[entityPrimaryKeyProperty] === nodeId);
      const name = node ? labelNode(node) : null;

      track('node_unplaced', { node_id: nodeId });
      const stored = dispatch(
        updateNode({
          nodeId,
          attributePatch: unplaceNodeAttributePatch(layoutVariable),
          currentStep,
        }),
      ).then(writeSucceeded);
      announce(
        name ? `${name} returned to the drawer.` : 'Returned to the drawer.',
      );
      return stored;
    },
    [
      allNodes,
      labelNode,
      dispatch,
      layoutVariable,
      currentStep,
      track,
      announce,
    ],
  );

  const drawerDropTarget = useMemo(
    () => ({
      accepts: [PLACED_NODE_ITEM_TYPE],
      announcedName: 'Drawer',
      // Back in the drawer, the person is no longer placed.
      dropSound: 'toggle-off' as const,
      onDrop: async (nodes: readonly NcNode[]) => {
        let stored = false;
        for (const node of nodes) {
          stored =
            (await handleUnplaceNode(node[entityPrimaryKeyProperty])) || stored;
        }
        return stored;
      },
    }),
    [handleUnplaceNode],
  );

  const simulationHandlers =
    layoutMode === 'AUTOMATIC'
      ? {
          moveNode: simulation.moveNode,
          releaseNode: simulation.releaseNode,
        }
      : null;

  return (
    <div
      className="interface h-full overflow-hidden"
      ref={interfaceRef}
      data-testid="sociogram"
      data-layout-mode={layoutMode}
      data-simulation-running={simulation.isRunning}
    >
      {measurementContainer}
      <Canvas
        backgroundClassName={
          stageBackground.image === undefined
            ? undefined
            : 'phone-landscape:-inset-4 tablet-landscape:-inset-6 desktop:-inset-x-8 -inset-2'
        }
        background={
          stageBackground.image === undefined ? (
            <StageBackground
              background={stageBackground}
              className="h-full"
              data-testid="sociogram-concentric-background"
            />
          ) : (
            <StageBackground background={stageBackground} />
          )
        }
        nodes={canvasNodes}
        edges={edges}
        store={store}
        selectedNodeId={selectedNodeId}
        highlightAttribute={highlightAttribute}
        onNodeSelect={handleNodeSelect}
        // Mirrors handleNodeSelect's own branching, so what is announced as a
        // toggle is exactly what activation operates on.
        nodeToggle={
          createEdge
            ? 'edge'
            : allowHighlighting && highlightAttribute
              ? 'highlight'
              : null
        }
        onNodeDragEnd={handleNodeDragEnd}
        onDrop={handleDrop}
        simulation={simulationHandlers}
        nodeDragSource={
          layoutMode === 'MANUAL' ? PLACED_NODE_DRAG_SOURCE : undefined
        }
        onNodeRemove={layoutMode === 'MANUAL' ? handleUnplaceNode : null}
      />
      {layoutMode === 'MANUAL' && (
        <NodeDrawer
          nodes={sortedUnplacedNodes}
          dragSource={UNPLACED_NODE_DRAG_SOURCE}
          floating
          dropTarget={drawerDropTarget}
        />
      )}
      <CollapsablePrompts dragConstraints={interfaceRef}>
        {layoutMode === 'AUTOMATIC' && (
          <SimulationPanel
            simulationEnabled={simulation.simulationEnabled}
            onToggle={simulation.toggleSimulation}
          />
        )}
      </CollapsablePrompts>
    </div>
  );
};

export default Sociogram;
