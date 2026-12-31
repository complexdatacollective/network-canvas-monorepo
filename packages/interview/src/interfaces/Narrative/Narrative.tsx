'use client';

import { get } from 'es-toolkit/compat';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { useAppIntl } from '@codaco/app-i18n/react';
import Node from '@codaco/fresco-ui/Node';
import { filteredNetwork } from '@codaco/network-query';
import { getStageNodeTypes } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';

import { useTrack } from '../../analytics/useTrack';
import Canvas from '../../canvas/Canvas';
import ConvexHullLayer from '../../canvas/ConvexHullLayer';
import StageBackground from '../../canvas/StageBackground';
import { useAutoLayout } from '../../canvas/useAutoLayout';
import { createCanvasStore } from '../../canvas/useCanvasStore';
import { useNodeMeasurement } from '../../hooks/useNodeMeasurement';
import { useStageSelector } from '../../hooks/useStageSelector';
import { useOptionalLocalizedText } from '../../localization/ProtocolLocalizationProvider';
import { useStageWording } from '../../localization/useStageWording';
import {
  getCategoricalOptions,
  getNetwork,
  getStageRuleReads,
} from '../../selectors/session';
import type { StageProps } from '../../types';
import { compareCodeUnits } from '../../utils/compareCodeUnits';
import { interfaceMessages } from '../messages';
import Annotations, { type AnnotationsHandle } from './Annotations';
import BehavioursPanel, { type DrawingWords } from './BehavioursPanel';
import PresetSwitcher from './PresetSwitcher';

type NarrativeProps = StageProps<'Narrative'>;

// Held as one value so a network with nobody in it does not look like a new
// network on every render.
const NO_NODES: NcNode[] = [];
const NO_EDGES: NcEdge[] = [];

const Narrative = ({ stage }: NarrativeProps) => {
  const intl = useAppIntl();
  // The whole network: a Narrative has no filter of its own, and each preset
  // narrows the network for itself (below).
  const network = useStageSelector(getNetwork);
  const ruleReads = useStageSelector(getStageRuleReads);

  // The stage's own words (`stage-wording/narrative.ts`), and Network
  // Canvas's where the stage holds none. A heading is shown only while a
  // preset has something to list under it.
  const wording = useStageWording(stage);
  const headings = {
    attributes: useOptionalLocalizedText(wording.shown('attributesHeading')),
    links: useOptionalLocalizedText(wording.shown('linksHeading')),
    groups: useOptionalLocalizedText(wording.shown('groupsHeading')),
  };
  // The drawing tools, shown while the stage's drawing is on, are worded
  // alike on every Narrative (the protocol's interface text).
  const drawingWords: DrawingWords | undefined = stage.behaviours?.freeDraw
    ? {
        toggleDrawing: intl.formatMessage(interfaceMessages.toggleDrawing),
        toggleFreezing: intl.formatMessage(interfaceMessages.toggleFreezing),
        resetAnnotations: intl.formatMessage(
          interfaceMessages.resetAnnotations,
        ),
      }
    : undefined;
  const interfaceRef = useRef<HTMLDivElement>(null);

  const [presetIndex, setPresetIndex] = useState(0);
  const [showConvexHulls, setShowConvexHulls] = useState(true);
  const [showEdges, setShowEdges] = useState(true);
  const [showHighlightedNodes, setShowHighlightedNodes] = useState(true);
  const [highlightIndex, setHighlightIndex] = useState(0);
  const [isDrawingEnabled, setIsDrawingEnabled] = useState(false);
  const [isFrozen, setIsFrozen] = useState(false);

  const annotationLayer = useRef<AnnotationsHandle>(null);

  // Zustand store for real-time positions
  const [store] = useState(() => createCanvasStore());

  // Measure the rendered node size off-screen so the layout's collision radius
  // tracks the live `--theme-root-size` scaling. A size="sm" Node matches the
  // on-canvas nodes (CanvasNode renders the same UINode at size="sm"); the
  // measured box depends only on size + the inherited cascade. The returned
  // measurementContainer is rendered INSIDE the interface div below so it
  // inherits --theme-root-size from the Shell.
  const { nodeWidth, measurementContainer } = useNodeMeasurement({
    component: <Node size="sm" />,
  });

  const handleToggleDrawing = useCallback(() => {
    setIsDrawingEnabled((prev) => !prev);
  }, []);

  const handleToggleHulls = useCallback(() => {
    setShowConvexHulls((prev) => !prev);
  }, []);

  const handleToggleEdges = useCallback(() => {
    setShowEdges((prev) => !prev);
  }, []);

  const handleToggleHighlighting = useCallback(() => {
    setShowHighlightedNodes((prev) => !prev);
  }, []);

  const handleChangeHighlightIndex = useCallback((index: number) => {
    setHighlightIndex(index);
  }, []);

  const handleToggleFreeze = useCallback(() => {
    setIsFrozen((prev) => !prev);
  }, []);

  const track = useTrack();

  const handleResetInteractions = useCallback(() => {
    track('annotations_reset');
    annotationLayer.current?.reset();
  }, [track]);

  const handleChangePreset = useCallback(
    (index: number) => {
      if (index !== presetIndex) {
        const direction =
          index > presetIndex
            ? 'forward'
            : index < presetIndex
              ? 'back'
              : 'jumped';
        track('narrative_preset_changed', { preset_index: index, direction });
        setShowConvexHulls(true);
        setShowEdges(true);
        setShowHighlightedNodes(true);
        setHighlightIndex(0);
        setPresetIndex(index);
      }
    },
    [presetIndex, track],
  );

  useEffect(() => {
    track('narrative_preset_updated', {
      // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a change of preset is reported by handleChangePreset
      preset_index: presetIndex,
      changed: 'highlight',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a change of preset is reported by handleChangePreset
  }, [highlightIndex]);

  const skipFirstHullsRef = useRef(true);
  useEffect(() => {
    if (skipFirstHullsRef.current) {
      skipFirstHullsRef.current = false;
      return;
    }
    track('narrative_preset_updated', {
      // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a change of preset is reported by handleChangePreset
      preset_index: presetIndex,
      changed: 'group',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a change of preset is reported by handleChangePreset
  }, [showConvexHulls]);

  const skipFirstEdgesRef = useRef(true);
  useEffect(() => {
    if (skipFirstEdgesRef.current) {
      skipFirstEdgesRef.current = false;
      return;
    }
    track('narrative_preset_updated', {
      // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a change of preset is reported by handleChangePreset
      preset_index: presetIndex,
      changed: 'edge_type',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a change of preset is reported by handleChangePreset
  }, [showEdges]);

  // Stage properties
  const { presets } = stage;
  const currentPreset = presets[presetIndex];

  // The people and connections this preset shows: the whole network, or what
  // the preset's own filter leaves of it.
  const presetFilter = currentPreset?.filter;
  const { nodes, edges } = useMemo(() => {
    if (!network) return { nodes: NO_NODES, edges: NO_EDGES };
    const shown = filteredNetwork(network, presetFilter, ruleReads);
    return { nodes: shown.nodes, edges: shown.edges };
  }, [network, presetFilter, ruleReads]);

  // Behaviour Configuration
  const allowRepositioning = get(stage, 'behaviours.allowRepositioning', false);
  const freeDraw = get(stage, 'behaviours.freeDraw', false);
  // Default OFF: the automatic layout only runs when a protocol explicitly
  // enables it (Architect sets it on for new Narrative stages). A stage that
  // leaves it unset keeps its hand-authored static node positions.
  const automaticLayoutEnabled = get(
    stage,
    'behaviours.automaticLayout',
    false,
  );

  // Display Properties
  const layoutId = currentPreset?.layout ?? '';
  const highlight = currentPreset?.highlight ?? [];
  const convexHullVariable = showConvexHulls
    ? (currentPreset?.groupVariable ?? '')
    : '';

  // Background Configuration
  const stageBackground = stage.background;

  // Only nodes of the stage's subject types that hold a position in the
  // preset's layout are shown. Another stage may have placed nodes of other
  // types in the same layout.
  const subjectTypes = useMemo(() => getStageNodeTypes(stage), [stage]);
  const nodesWithLayout = useMemo(
    () =>
      layoutId
        ? nodes.filter(
            (node) =>
              subjectTypes.includes(node.type) &&
              node[entityAttributesProperty][layoutId],
          )
        : [],
    [nodes, layoutId, subjectTypes],
  );

  // Filter edges by display types
  const displayEdgeTypes = currentPreset?.edges?.display?.map(
    ({ type }) => type,
  );
  const filteredEdges = useMemo(
    () =>
      showEdges && displayEdgeTypes
        ? edges.filter((edge) => displayEdgeTypes.includes(edge.type))
        : [],
    [edges, showEdges, displayEdgeTypes],
  );

  // Replay authored positions only when the SET of laid-out nodes or the layout
  // variable changes — not on unrelated node-attribute updates, which would
  // otherwise snap the live interactive layout back to its authored coords
  // mid-session.
  const nodeIdsKey = useMemo(
    () =>
      nodesWithLayout
        .map((node) => node[entityPrimaryKeyProperty])
        .toSorted(compareCodeUnits)
        .join(','),
    [nodesWithLayout],
  );
  const nodesWithLayoutRef = useRef(nodesWithLayout);
  useLayoutEffect(() => {
    nodesWithLayoutRef.current = nodesWithLayout;
  }, [nodesWithLayout]);

  // Sync positions from nodes when the preset's layout or the node set changes. This
  // runs before useAutoLayout reads store.positions to seed the simulation.
  useEffect(() => {
    store.getState().syncFromNodes(nodesWithLayoutRef.current, layoutId);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- nodeIdsKey is the trigger: the nodes are read from the ref
  }, [nodeIdsKey, layoutId, store]);

  // Read-only but fully interactive layout. persist:false makes syncToRedux
  // unreachable, so a node's position in the layout is never written — but it is
  // otherwise as interactive as the Sociogram's: it runs continuously (settling
  // then idling), dragging a node reheats it (via the simulation handlers wired
  // into the Canvas below), and the participant can pause/resume it from the
  // behaviours panel. It is driven by the SAME display-gated inputs the canvas
  // renders — convexHullVariable (groups) and filteredEdges (links) — so toggling
  // groups or links re-runs it to match: toggling groups re-seeds (cohesion
  // on/off), toggling links updates the edge force in place. Group cohesion is
  // inert when no groupVariable is set (getGroupKeys returns [] for every node).
  const layout = useAutoLayout({
    enabled: automaticLayoutEnabled && nodesWithLayout.length > 0,
    nodes: nodesWithLayout,
    edges: filteredEdges,
    store,
    nodeRadius: nodeWidth / 2,
    layoutId,
    groupVariable: convexHullVariable,
    persist: false,
    runMode: 'continuous',
    mockLayout: 'identity',
  });

  // Get categorical options for convex hulls. Use useStageSelector (which
  // reads displayedStep, not currentStep) so a stale render during a stage
  // exit animation doesn't briefly resolve options against the next stage's
  // subject type.
  const categoricalOptions = useStageSelector((state, step) =>
    getCategoricalOptions(state, step, {
      variableId: convexHullVariable,
    }),
  );

  // The selected highlight entry names one boolean attribute per node type;
  // a node lights when its type's attribute is set.
  const highlightEntry = showHighlightedNodes
    ? highlight[highlightIndex]
    : undefined;
  const highlightAttributes = useMemo(
    () =>
      highlightEntry === undefined
        ? undefined
        : Object.fromEntries(
            highlightEntry.attributes.map(({ type, variable }) => [
              type,
              variable,
            ]),
          ),
    [highlightEntry],
  );

  const underlays = convexHullVariable ? (
    <ConvexHullLayer
      store={store}
      nodes={nodesWithLayout}
      groupVariable={convexHullVariable}
      categoricalOptions={categoricalOptions}
    />
  ) : null;

  const foreground =
    freeDraw && isDrawingEnabled ? (
      <Annotations ref={annotationLayer} isFrozen={isFrozen} />
    ) : null;

  return (
    <div
      // oxlint-disable-next-line tailwindcss/no-conflicting-classes -- p-0 deliberately overrides the interface utility's padding: the canvas fills the screen
      className="interface h-full overflow-hidden p-0"
      ref={interfaceRef}
      data-testid="narrative"
      data-simulation-running={layout.isRunning}
    >
      {measurementContainer}
      <Canvas
        background={<StageBackground background={stageBackground} />}
        underlays={underlays}
        foreground={foreground}
        nodes={nodesWithLayout}
        edges={filteredEdges}
        store={store}
        selectedNodeId={null}
        highlightAttributes={highlightAttributes}
        onNodeDragEnd={undefined}
        allowRepositioning={allowRepositioning}
        simulation={
          automaticLayoutEnabled
            ? { moveNode: layout.moveNode, releaseNode: layout.releaseNode }
            : null
        }
      />
      {/* The tools are centred on the start edge, between the rows of
          interview controls, and the preset panel starts at the top beside
          them. */}
      <div className="pointer-events-none absolute inset-s-4 top-(--interview-top-row) bottom-(--interview-bottom-row) z-10 flex gap-4">
        <BehavioursPanel
          showLayoutToggle={
            automaticLayoutEnabled && nodesWithLayout.length > 0
          }
          simulationEnabled={layout.simulationEnabled}
          onToggleSimulation={layout.toggleSimulation}
          drawingWords={freeDraw ? drawingWords : undefined}
          isDrawingEnabled={isDrawingEnabled}
          isFrozen={isFrozen}
          onToggleDrawing={handleToggleDrawing}
          onToggleFreeze={handleToggleFreeze}
          onReset={handleResetInteractions}
        />
        <PresetSwitcher
          presets={presets}
          activePreset={presetIndex}
          highlightIndex={highlightIndex}
          showHighlighting={showHighlightedNodes}
          showEdges={showEdges}
          showHulls={showConvexHulls}
          headings={headings}
          onChangePreset={handleChangePreset}
          onToggleHulls={handleToggleHulls}
          onToggleEdges={handleToggleEdges}
          onChangeHighlightIndex={handleChangeHighlightIndex}
          onToggleHighlighting={handleToggleHighlighting}
          dragConstraints={interfaceRef}
        />
      </div>
    </div>
  );
};

export default Narrative;
