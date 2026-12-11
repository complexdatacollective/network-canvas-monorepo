'use client';
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';

import { commonMessages } from '@codaco/app-i18n/common';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import Node from '@codaco/fresco-ui/Node';
import type { ActivationSource } from '@codaco/fresco-ui/Node';
import OptionLabel from '@codaco/fresco-ui/OptionLabel';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import type {
  ComposerForm,
  ResolvedSubject,
  Variable,
} from '@codaco/protocol-validation';
import {
  edgeTypeAllowsEndpoints,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  isNetworkComposerStageMetadata,
  type NcEdge,
  type NcNode,
} from '@codaco/shared-consts';
import { findEdge } from '@codaco/shared-consts/edge-identity';

import { isRuledOutForConnection } from '../../canvas/connectEndpoints';
import ConvexHullLayer from '../../canvas/ConvexHullLayer';
import StageBackground from '../../canvas/StageBackground';
import { useAutoLayout } from '../../canvas/useAutoLayout';
import { createCanvasStore } from '../../canvas/useCanvasStore';
import EdgeSheet from '../../components/EdgeSheet';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import { rejectedWriteMessage } from '../../forms/writeSubmissionResult';
import { useNodeMeasurement } from '../../hooks/useNodeMeasurement';
import { useStageSelector } from '../../hooks/useStageSelector';
import { runtimeMessages } from '../../i18n/runtimeMessages';
import { useResolveLocalizedString } from '../../localization/ProtocolLocalizationProvider';
import {
  getNetworkEdges,
  getNetworkNodesForType,
  getStageMetadata,
} from '../../selectors/session';
import { getCodebook } from '../../store/modules/protocol';
import { useAppDispatch } from '../../store/store';
import { useInterviewToast } from '../../toast/useInterviewToast';
import type { StageProps } from '../../types';
import type { PassphraseNoticeStatus } from '../Anonymisation/PassphraseNotice';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';
import { usePassphrase } from '../Anonymisation/usePassphrase';
import { useProtectedFormValues } from '../Anonymisation/useProtectedFormValues';
import { interfaceMessages } from '../messages';
import ComposerCanvas, { type NodeTapModifiers } from './ComposerCanvas';
import { nextGridPosition } from './gridPlacement';
import type { ActiveGroup, GroupVariable } from './GroupPicker';
import Inspector from './Inspector';
import type { NodeEntryTool } from './NodeEntryAddTool';
import ToolPalette, { type ComposerToolWords } from './ToolPalette';
import { useComposerActions } from './useComposerActions';
import { useComposerStore, createComposerStore } from './useComposerStore';
import { createUndoStore } from './useUndoStore';

type NetworkComposerProps = StageProps<'NetworkComposer'>;

const hasGroupValue = (raw: unknown, value: string): boolean => {
  if (raw == null) return false;
  const values = Array.isArray(raw) ? raw : [raw];
  return values.some(
    (groupValue) =>
      (typeof groupValue === 'string' || typeof groupValue === 'number') &&
      String(groupValue) === value,
  );
};

// One entity the drawer edits. A reciprocal line has two, one per direction,
// each under a heading naming its direction.
type EditorSection = {
  entityId: string;
  heading?: string;
  attributes: NcNode[typeof entityAttributesProperty];
  unavailable?: readonly string[];
  passphraseStatus?: PassphraseNoticeStatus;
  // A directed edge whose opposite does not exist can be turned round.
  reversible?: boolean;
};

type DrawerEditor = {
  kind: 'node' | 'edge';
  title: string;
  form: ComposerForm | undefined;
  subject: Extract<ResolvedSubject, { entity: 'node' | 'edge' }>;
  sections: readonly EditorSection[];
};

const NO_ATTRIBUTES: EditorSection['attributes'] = {};
const NO_VARIABLES: Record<string, Variable> = {};

const sameSection = (a: EditorSection, b: EditorSection) =>
  a.entityId === b.entityId &&
  a.heading === b.heading &&
  a.attributes === b.attributes &&
  a.unavailable === b.unavailable &&
  a.passphraseStatus === b.passphraseStatus &&
  a.reversible === b.reversible;

const sameEditor = (a: DrawerEditor, b: DrawerEditor) =>
  a.kind === b.kind &&
  a.title === b.title &&
  a.form === b.form &&
  a.subject.entity === b.subject.entity &&
  a.subject.type === b.subject.type &&
  a.sections.length === b.sections.length &&
  a.sections.every((section, index) => {
    const other = b.sections[index];
    return other !== undefined && sameSection(section, other);
  });

const NetworkComposer = (stageProps: NetworkComposerProps) => {
  const intl = useAppIntl();
  const { stage } = stageProps;
  const dispatch = useAppDispatch();
  const { currentStep } = useCurrentStep();
  const shouldReduceMotion = usePrefersReducedMotion();
  const { confirm } = useDialog();
  const resolve = useResolveLocalizedString();
  // The words every Network Composer shows alike, which the protocol holds
  // as interface text (`interface-text-entries.ts`).
  const toolWords: ComposerToolWords = {
    addNamePlaceholder: intl.formatMessage(
      interfaceMessages.addNamePlaceholder,
    ),
    automaticLayout: intl.formatMessage(
      interfaceMessages.composerAutomaticLayout,
    ),
    drawConnection: intl.formatMessage(interfaceMessages.composerDrawEdge),
    groups: intl.formatMessage(interfaceMessages.composerGroups),
  };

  const layoutId = stage.layout;

  // Background Configuration
  const stageBackground = stage.background;

  // Automatic layout is an interview-time choice, not a fixed stage config. The
  // schema's automaticLayout boolean only seeds the initial value; the
  // participant's live toggle is persisted in stage metadata so it sticks across
  // navigation.
  const stageMetadata = useStageSelector(getStageMetadata);
  const automaticLayoutDefault = stage.behaviours?.automaticLayout ?? false;
  const persistedAutomaticLayout = isNetworkComposerStageMetadata(stageMetadata)
    ? stageMetadata.automaticLayout
    : undefined;
  const automaticLayout = persistedAutomaticLayout ?? automaticLayoutDefault;
  const layoutMode: 'AUTOMATIC' | 'MANUAL' = automaticLayout
    ? 'AUTOMATIC'
    : 'MANUAL';

  // People and relationships whose deletion has been asked for. A deletion
  // waits its turn in the history, so until it is made they are shown as
  // gone, and cannot be selected again.
  const [deleting, setDeleting] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const storedNodes = useStageSelector(getNetworkNodesForType);
  const storedEdges = useStageSelector(getNetworkEdges);
  const nodes = useMemo(
    () =>
      deleting.size === 0
        ? storedNodes
        : storedNodes.filter(
            (node) => !deleting.has(node[entityPrimaryKeyProperty]),
          ),
    [storedNodes, deleting],
  );
  const edges = useMemo(
    () =>
      deleting.size === 0
        ? storedEdges
        : storedEdges.filter(
            (edge) =>
              !deleting.has(edge[entityPrimaryKeyProperty]) &&
              !deleting.has(edge.from) &&
              !deleting.has(edge.to),
          ),
    [storedEdges, deleting],
  );
  const deleteEntities = useCallback(
    (ids: readonly string[], remove: () => Promise<void>) => {
      setDeleting((current) => new Set([...current, ...ids]));
      void remove().finally(() => {
        setDeleting((current) => {
          const next = new Set(current);
          for (const id of ids) next.delete(id);
          return next;
        });
      });
    },
    [],
  );

  const codebook = useSelector(getCodebook);

  const nodeVariablesOf = useCallback(
    (type: string) => codebook?.node?.[type]?.variables ?? {},
    [codebook],
  );
  const nodeTypes = useMemo(
    () => stage.nodes.map((entry) => entry.subject.type),
    [stage.nodes],
  );

  // Names added here, and values edited in the drawer, are stored encrypted
  // when their variables are marked encrypted, which needs the interview's
  // key to be in force.
  const quickAddEncrypted = (entry: (typeof stage.nodes)[number]) =>
    !!nodeVariablesOf(entry.subject.type)[entry.quickAdd]?.encrypted;
  const writesEncrypted = stage.nodes.some(
    (entry) =>
      quickAddEncrypted(entry) ||
      (entry.form?.fields ?? []).some(
        (field) =>
          !!nodeVariablesOf(entry.subject.type)[field.variable]?.encrypted,
      ),
  );
  const { unlocked, requirePassphrase } = usePassphrase();
  const nodeEntryTools: NodeEntryTool[] = stage.nodes.map((entry) => ({
    id: entry.id,
    type: entry.subject.type,
    label: resolve(entry.label).text,
    quickAdd: entry.quickAdd,
    form: entry.form,
    locked: quickAddEncrypted(entry) && !unlocked,
  }));
  const { showToast } = useInterviewToast();

  useEffect(() => {
    if (writesEncrypted) requirePassphrase();
  }, [writesEncrypted, requirePassphrase]);

  const [canvasStore] = useState(() => createCanvasStore());
  const [composerStore] = useState(() => createComposerStore());
  const [undoStore] = useState(() => createUndoStore());

  const actions = useComposerActions({
    nodeTypes,
    layoutId: stage.layout,
    automaticLayoutDefault,
    currentStep,
    undoStore,
    dispatch,
  });

  const rootRef = useRef<HTMLDivElement>(null);

  const selectedNodeIds = useComposerStore(
    composerStore,
    (s) => s.selectedNodeIds,
  );
  const selectedEdgeIds = useComposerStore(
    composerStore,
    (s) => s.selectedEdgeIds,
  );
  const currentTool = useComposerStore(composerStore, (s) => s.activeTool);
  const pendingEdgeSource = useComposerStore(
    composerStore,
    (s) => s.pendingEdgeSource,
  );

  // With an edge type chosen, a person its endpoint rules leave nobody to
  // join to (or, once a first person is chosen, who cannot be joined to
  // them) is disabled.
  const isNodeDisabled = useCallback(
    (node: NcNode) => {
      if (currentTool.kind !== 'edge' || codebook === undefined) return false;
      return isRuledOutForConnection({
        codebook,
        edgeType: currentTool.edgeType,
        node,
        source:
          pendingEdgeSource === null
            ? undefined
            : nodes.find(
                (n) => n[entityPrimaryKeyProperty] === pendingEdgeSource,
              ),
        candidates: nodes,
      });
    },
    [currentTool, codebook, pendingEdgeSource, nodes],
  );

  // The edges of the selected line as they are now: one, or both edges of a
  // reciprocal pair.
  const selectedEdges = useMemo(
    () =>
      selectedEdgeIds.flatMap(
        (id) => edges.find((e) => e[entityPrimaryKeyProperty] === id) ?? [],
      ),
    [selectedEdgeIds, edges],
  );
  const [selectedEdge, partnerEdge] = selectedEdges;
  const nodeById = (id: string) =>
    storedNodes.find((n) => n[entityPrimaryKeyProperty] === id);
  // The two people a reciprocal line joins, which its sections and the
  // confirmation of deleting both of its edges name.
  const lineStart =
    selectedEdge !== undefined ? nodeById(selectedEdge.from) : undefined;
  const lineEnd =
    selectedEdge !== undefined ? nodeById(selectedEdge.to) : undefined;
  const lineStartLabel = useNodeLabel(lineStart) ?? '';
  const lineEndLabel = useNodeLabel(lineEnd) ?? '';

  // A line with both edges of a reciprocal pair is deleted whole only once the
  // participant agrees, as the line alone does not show that it is two.
  const deleteSelectedEdges = useCallback(
    async (ids: readonly string[]) => {
      if (ids.length > 1) {
        let agreed = false;
        await confirm({
          title: intl.formatMessage(interfaceMessages.composerDeleteBothTitle),
          description: intl.formatMessage(
            interfaceMessages.composerDeleteBothDescription,
            { first: lineStartLabel, second: lineEndLabel },
          ),
          confirmLabel: intl.formatMessage(commonMessages.delete),
          intent: 'destructive',
          onConfirm: () => {
            agreed = true;
          },
        });
        if (!agreed) return;
        deleteEntities(ids, () => actions.deleteEdgesById(ids));
      } else {
        const [id] = ids;
        if (id === undefined) return;
        deleteEntities([id], () => actions.deleteEdgeById(id));
      }
      composerStore.getState().deselectDeleted();
    },
    [
      confirm,
      intl,
      lineStartLabel,
      lineEndLabel,
      deleteEntities,
      actions,
      composerStore,
    ],
  );

  // Sync node positions from Redux into the canvas store.
  // In automatic mode, only initialise new nodes — the simulation owns positions.
  useEffect(() => {
    if (layoutMode === 'AUTOMATIC') {
      canvasStore.getState().syncNewFromNodes(nodes, layoutId);
    } else {
      canvasStore.getState().syncFromNodes(nodes, layoutId);
    }
  }, [nodes, layoutId, canvasStore, layoutMode]);

  // Measure the rendered node size off-screen so the auto-layout collision radius
  // tracks the live --theme-root-size scaling (mirrors the Sociogram).
  const { nodeWidth, measurementContainer } = useNodeMeasurement({
    component: <Node size="sm" />,
  });

  // The categorical variable configured for convex-hull groups, with its
  // options; null when unset, missing from the codebook, or not categorical.
  // Groups are offered only on a stage with one node entry.
  const [soleEntry, ...otherEntries] = stage.nodes;
  const nodeVariables =
    soleEntry !== undefined && otherEntries.length === 0
      ? nodeVariablesOf(soleEntry.subject.type)
      : {};
  const hullVariableId = stage.convexHullVariable;
  const hullVariable =
    hullVariableId !== undefined ? nodeVariables[hullVariableId] : undefined;
  const hullOptions =
    hullVariable && 'options' in hullVariable
      ? hullVariable.options
      : undefined;
  const groupVariable: GroupVariable | null =
    hullVariableId !== undefined && hullVariable && hullOptions
      ? {
          id: hullVariableId,
          options: hullOptions.map((option) => ({
            value: String(option.value),
            label: resolve(option.label).text,
          })),
        }
      : null;

  // Shared force-directed engine — continuous and user-toggleable, persisting
  // settled positions back to Redux (same as the Sociogram). Active only when
  // automatic layout is on.
  const simulation = useAutoLayout({
    enabled: automaticLayout,
    nodes,
    edges,
    store: canvasStore,
    nodeRadius: nodeWidth / 2,
    layoutId,
    groupVariable: groupVariable?.id ?? '',
    persist: true,
    dispatch,
    currentStep,
    runMode: 'continuous',
    mockLayout: 'grid',
  });

  const handleNodeDragEnd = useCallback(
    (nodeId: string, position: { x: number; y: number }) => {
      // In automatic layout a drag only nudges the layout, which decides
      // where the person comes to rest, so the move is saved without being a
      // step to undo.
      if (layoutMode === 'AUTOMATIC') {
        void actions.placeNode(nodeId, position);
        return;
      }
      void actions.repositionNode(nodeId, position);
    },
    [actions, layoutMode],
  );

  // Nodes are added by name from the tool palette (not by tapping the canvas),
  // each landing on the next free grid cell from the top-left.
  const handleAddNode = useCallback(
    async (entryId: string, name: string) => {
      const entry = stage.nodes.find((candidate) => candidate.id === entryId);
      if (entry === undefined) return false;
      try {
        await actions.createNodeAt(
          {
            type: entry.subject.type,
            quickAdd: entry.quickAdd,
            useEncryption: !!nodeVariablesOf(entry.subject.type)[entry.quickAdd]
              ?.encrypted,
          },
          name,
          nextGridPosition,
        );
        return true;
      } catch (error) {
        showToast({
          description: intl.formatMessage(rejectedWriteMessage(error)),
          variant: 'destructive',
          anchor: 'forward',
        });
        return false;
      }
    },
    [actions, showToast, intl, stage.nodes, nodeVariablesOf],
  );

  const handleBackgroundTap = useCallback(() => {
    rootRef.current?.focus();
    const { clearSelection, setPendingEdgeSource } = composerStore.getState();
    clearSelection();
    setPendingEdgeSource(null);
  }, [composerStore]);

  const handleNodeTap = useCallback(
    async (
      tappedId: string,
      modifiers: NodeTapModifiers,
      activationSource: ActivationSource = 'pointer',
    ) => {
      // A pointer tap has no focus of its own to preserve, so the stage root
      // takes it to keep its shortcuts live. Taking it from a keyboard user
      // would throw them back to the tool palette after every selection.
      if (activationSource !== 'keyboard') rootRef.current?.focus();
      const {
        activeTool,
        pendingEdgeSource: armedSource,
        setPendingEdgeSource,
        selectOnlyNode,
        toggleNodeInSelection,
      } = composerStore.getState();

      if (activeTool.kind === 'select') {
        if (modifiers.shift || modifiers.meta) {
          toggleNodeInSelection(tappedId);
        } else {
          selectOnlyNode(tappedId);
        }
        return;
      }

      if (activeTool.kind === 'group') {
        // Toggle this node's membership in the active group (a categorical value).
        void actions.toggleGroupMembership(
          tappedId,
          activeTool.variable,
          activeTool.value,
        );
        return;
      }

      if (activeTool.kind !== 'edge') {
        return;
      }

      const { edgeType } = activeTool;

      if (armedSource === null) {
        // Arm: the first node tapped enters the linking state.
        setPendingEdgeSource(tappedId);
        return;
      }

      if (armedSource === tappedId) {
        // Cancel: tapping the same node clears the pending source.
        setPendingEdgeSource(null);
        return;
      }

      // Complete: tap on a different node — toggle the edge undo-aware.
      const source = armedSource;
      setPendingEdgeSource(null);
      await actions.toggleEdge(source, tappedId, edgeType);
    },
    [composerStore, actions],
  );

  const handleEdgeTap = useCallback(
    (edgeIds: readonly string[]) => {
      rootRef.current?.focus();
      const { activeTool, selectEdge } = composerStore.getState();
      if (activeTool.kind !== 'select') return;
      selectEdge(edgeIds);
    },
    [composerStore],
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      const target = e.target;
      const inFormField =
        target instanceof Element &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');

      const isUndo =
        (e.metaKey || e.ctrlKey) &&
        !e.shiftKey &&
        (e.key === 'z' || e.key === 'Z');
      const isRedo =
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey &&
        (e.key === 'z' || e.key === 'Z');
      const isDelete = e.key === 'Delete' || e.key === 'Backspace';

      if (inFormField) return;

      if (isUndo) {
        e.preventDefault();
        void undoStore.getState().undo();
        return;
      }

      if (isRedo) {
        e.preventDefault();
        void undoStore.getState().redo();
        return;
      }

      if (isDelete) {
        const {
          selectedNodeIds: nodeIds,
          selectedEdgeIds: edgeIds,
          deselectDeleted,
        } = composerStore.getState();
        if (nodeIds.size > 0) {
          const ids = [...nodeIds];
          deleteEntities(ids, () => actions.deleteNodesById(ids));
          deselectDeleted();
        } else if (edgeIds.length > 0) {
          void deleteSelectedEdges(edgeIds);
        }
      }
    },
    [composerStore, undoStore, actions, deleteEntities, deleteSelectedEdges],
  );

  const handleToggleAutomaticLayout = useCallback(() => {
    void actions.toggleAutomaticLayout(() => canvasStore.getState().positions);
  }, [actions, canvasStore]);

  const edgeEntries = (stage.edges ?? []).map((edgeDef) => {
    const edgeType = edgeDef.subject.type;
    return {
      edgeType,
      label: resolve(edgeDef.label).text,
      color: codebook?.edge?.[edgeType]?.color,
    };
  });

  const handleSelectGroup = useCallback(
    (variable: string, value: string) => {
      composerStore
        .getState()
        .setActiveTool({ kind: 'group', variable, value });
    },
    [composerStore],
  );

  const activeGroup: ActiveGroup | null =
    currentTool.kind === 'group'
      ? { variable: currentTool.variable, value: currentTool.value }
      : null;
  // The active group's variable can only be the stage's single hull variable.
  const activeGroupLabel: string =
    activeGroup !== null
      ? (groupVariable?.options.find(
          (option) => option.value === activeGroup.value,
        )?.label ?? activeGroup.value)
      : '';

  // Hulls are always drawn when a hull variable is configured, so participants
  // can see groups while adding to them from select mode.
  const hulls =
    groupVariable !== null ? (
      <ConvexHullLayer
        store={canvasStore}
        nodes={nodes}
        groupVariable={groupVariable.id}
        categoricalOptions={groupVariable.options}
      />
    ) : null;

  // Bulk group assignment for a multi-node selection: in group mode a single
  // toggle targets the active group; in select mode (where lasso selection is
  // enabled by the hull variable) one toggle per group option.
  const groupColorIndex = (value: string) => {
    const index =
      groupVariable?.options.findIndex((option) => option.value === value) ??
      -1;
    return index >= 0 ? index + 1 : undefined;
  };
  const selectionGroupOptions = (() => {
    if (selectedNodeIds.size < 2) return [];
    if (activeGroup !== null) {
      return [
        {
          variable: activeGroup.variable,
          value: activeGroup.value,
          label: activeGroupLabel,
          colorIndex: groupColorIndex(activeGroup.value),
        },
      ];
    }
    if (currentTool.kind === 'select' && groupVariable !== null) {
      return groupVariable.options.map((option, index) => ({
        variable: groupVariable.id,
        value: option.value,
        label: option.label,
        colorIndex: index + 1,
      }));
    }
    return [];
  })();

  const selectedGroupValues = selectionGroupOptions
    .filter((option) =>
      nodes.some(
        (node) =>
          selectedNodeIds.has(node[entityPrimaryKeyProperty]) &&
          hasGroupValue(
            node[entityAttributesProperty][option.variable],
            option.value,
          ),
      ),
    )
    .map((option) => option.value);

  const handleSelectionGroupValueChange = (nextValues: string[]) => {
    const changedOption = selectionGroupOptions.find(
      (option) =>
        selectedGroupValues.includes(option.value) !==
        nextValues.includes(option.value),
    );
    if (changedOption === undefined) return;
    void actions.setGroupMembership(
      [...selectedNodeIds],
      changedOption.variable,
      changedOption.value,
      nextValues.includes(changedOption.value),
    );
  };

  const simulationHandlers =
    layoutMode === 'AUTOMATIC'
      ? {
          moveNode: simulation.moveNode,
          releaseNode: simulation.releaseNode,
        }
      : null;

  // Resolve what the drawer should show (if anything).
  const selectedNode =
    selectedNodeIds.size === 1
      ? (nodes.find(
          (n) => n[entityPrimaryKeyProperty] === [...selectedNodeIds][0],
        ) ?? null)
      : null;

  // The selected person's node entry: the one naming its type.
  const selectedNodeEntry =
    selectedNode !== null
      ? stage.nodes.find((entry) => entry.subject.type === selectedNode.type)
      : undefined;

  // The drawer shows and edits plaintext, and its title is the quick-add
  // name, so both are read through the passphrase.
  const drawerFields = useMemo(
    () =>
      selectedNodeEntry === undefined
        ? []
        : [
            ...(selectedNodeEntry.form?.fields ?? []),
            { variable: selectedNodeEntry.quickAdd },
          ],
    [selectedNodeEntry],
  );
  const selectedNodeValues = useProtectedFormValues(
    selectedNode,
    drawerFields,
    selectedNode !== null ? nodeVariablesOf(selectedNode.type) : NO_VARIABLES,
  );
  const selectedNodePassphraseStatus: PassphraseNoticeStatus | undefined =
    selectedNodeValues.status === 'ready'
      ? undefined
      : selectedNodeValues.status;

  const selectedEdgeFormEntry =
    selectedEdge !== undefined
      ? ((stage.edges ?? []).find(
          (ed) => ed.subject.type === selectedEdge.type,
        ) ?? null)
      : null;

  // A directed edge the stage draws can be turned round when the edge the
  // other way round does not exist and the endpoint rules allow it.
  const isReversible = (edge: NcEdge) => {
    if (codebook === undefined || selectedEdgeFormEntry === null) return false;
    if (!isDirectedEdgeType(codebook, edge.type)) return false;
    if (
      findEdge(edges, { from: edge.to, to: edge.from, type: edge.type }, true)
    )
      return false;
    const from = nodeById(edge.from);
    const to = nodeById(edge.to);
    return (
      from !== undefined &&
      to !== undefined &&
      edgeTypeAllowsEndpoints(codebook, edge.type, to.type, from.type)
    );
  };
  const directionHeading = (edge: NcEdge) =>
    intl.formatMessage(
      interfaceMessages.composerEdgeDirection,
      edge.from === selectedEdge?.from
        ? { source: lineStartLabel, target: lineEndLabel }
        : { source: lineEndLabel, target: lineStartLabel },
    );

  // The drawer opens for any single node or edge selection — even when there is
  // no form to edit (it then shows an empty state).
  const currentEditor: DrawerEditor | null = (() => {
    if (selectedNode !== null) {
      const ready =
        selectedNodeValues.status === 'ready' ? selectedNodeValues : undefined;
      const attributes = ready?.values ?? NO_ATTRIBUTES;
      const quickAdd = selectedNodeEntry?.quickAdd;
      const rawName = quickAdd !== undefined ? attributes[quickAdd] : undefined;
      const title =
        quickAdd !== undefined && ready?.unavailable.includes(quickAdd)
          ? intl.formatMessage(runtimeMessages.answerUnavailable)
          : typeof rawName === 'string' && rawName.trim() !== ''
            ? rawName
            : intl.formatMessage(runtimeMessages.unnamed);
      return {
        kind: 'node',
        title,
        form: selectedNodeEntry?.form,
        subject: { entity: 'node' as const, type: selectedNode.type },
        sections: [
          {
            entityId: selectedNode[entityPrimaryKeyProperty],
            attributes,
            unavailable: ready?.unavailable,
            passphraseStatus: selectedNodePassphraseStatus,
          },
        ],
      };
    }
    if (selectedEdge !== undefined) {
      return {
        kind: 'edge',
        // An edge an earlier stage drew, of a type this stage does not draw.
        title: selectedEdgeFormEntry
          ? resolve(selectedEdgeFormEntry.label).text
          : intl.formatMessage(runtimeMessages.connection),
        form: selectedEdgeFormEntry?.form,
        subject: { entity: 'edge', type: selectedEdge.type },
        sections: selectedEdges.map((edge) => ({
          entityId: edge[entityPrimaryKeyProperty],
          heading:
            partnerEdge === undefined ? undefined : directionHeading(edge),
          attributes: edge[entityAttributesProperty],
          reversible: isReversible(edge),
        })),
      };
    }
    return null;
  })();

  // Retain the last editor so its contents stay rendered through the drawer's
  // slide-out animation after the selection clears. It is rebuilt on every
  // render, so it is retained again only when it shows something different.
  const [lastEditor, setLastEditor] = useState(currentEditor);
  if (
    currentEditor !== null &&
    (lastEditor === null || !sameEditor(lastEditor, currentEditor))
  ) {
    setLastEditor(currentEditor);
  }
  const editor = currentEditor ?? lastEditor;

  const renderInspector = (
    shown: DrawerEditor,
    section: EditorSection,
    stacked: boolean,
  ) => (
    <Inspector
      key={section.entityId}
      stacked={stacked}
      entityId={section.entityId}
      form={shown.form}
      subject={shown.subject}
      attributes={section.attributes}
      unavailable={section.unavailable}
      passphraseStatus={section.passphraseStatus}
      onSave={(id, data) =>
        shown.kind === 'node'
          ? actions.updateNodeAttributes(id, data, `node-attr:${id}`)
          : actions.updateEdgeAttributes(id, data, `edge-attr:${id}`)
      }
      onDelete={(id) => {
        composerStore.getState().deleteFromSelection([id], () => {
          if (shown.kind === 'node') {
            deleteEntities([id], () => actions.deleteNodeById(id));
          } else {
            deleteEntities([id], () => actions.deleteEdgeById(id));
          }
        });
      }}
      onReverse={
        section.reversible
          ? (id) => {
              void actions.reverseEdge(id, (reversedId) =>
                composerStore.getState().selectEdge([reversedId]),
              );
            }
          : undefined
      }
      reverseLabel={intl.formatMessage(
        interfaceMessages.composerReverseDirection,
      )}
      guardDraft={composerStore.getState().guardDraft}
      overtakenEditNotice={intl.formatMessage(
        interfaceMessages.overtakenEditNotice,
      )}
    />
  );

  return (
    // tabIndex makes the div focusable so keydown events reach it.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- shortcut catcher: undo/redo and the editor keys bubble here from the controls inside (which keep their own semantics) or arrive while the root holds programmatic focus.
    <div
      ref={rootRef}
      className={`interface h-full overflow-hidden${
        stageBackground.image === undefined ? '' : ' p-0'
      }`}
      data-testid="network-composer"
      data-layout-mode={layoutMode}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
    >
      {measurementContainer}
      <ToolPalette
        composerStore={composerStore}
        undoStore={undoStore}
        edges={edgeEntries}
        words={toolWords}
        nodeEntries={nodeEntryTools}
        onAddNode={handleAddNode}
        groupVariable={groupVariable}
        activeGroup={activeGroup}
        onSelectGroup={handleSelectGroup}
        automaticLayout={automaticLayout}
        onToggleAutomaticLayout={handleToggleAutomaticLayout}
      />
      <AnimatePresence initial={false}>
        {selectionGroupOptions.length > 0 && (
          <div
            key="selection-group-membership"
            // Above the floating navigation, so that none of its options are
            // covered.
            className="pointer-events-none absolute inset-x-0 bottom-[max(var(--interview-bottom-row-full,0px),--spacing(4))] z-10 flex justify-center ps-24 pe-4 min-[68rem]:px-4"
          >
            <MotionSurface
              floating
              noContainer
              shadow="sm"
              spacing="none"
              initial={{ y: '120%', scale: 0.96, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: '120%', scale: 0.96, opacity: 0 }}
              transition={reduced(
                { default: springs.settle, opacity: { duration: 0.2 } },
                shouldReduceMotion,
              )}
              className="pointer-events-auto w-full max-w-4xl"
            >
              <ScrollArea
                aria-label="Group membership options"
                orientation="vertical"
                className="h-auto max-h-64 max-w-full"
                viewportClassName="px-3"
              >
                <ToggleGroup
                  multiple
                  aria-label="Group membership for selected people"
                  value={selectedGroupValues}
                  onValueChange={handleSelectionGroupValueChange}
                  className="grid w-full auto-rows-fr grid-cols-[repeat(auto-fit,minmax(--spacing(36),1fr))] gap-2"
                >
                  {selectionGroupOptions.map((option) => (
                    <Toggle
                      key={option.value}
                      value={option.value}
                      // Pressing and selecting animate as they do in
                      // ToggleButtonGroup: the button shrinks slightly while
                      // it is held, and the selection frame springs in.
                      render={
                        <motion.button
                          whileTap={{ scale: 0.95 }}
                          transition={reduced(
                            springs.press,
                            shouldReduceMotion,
                          )}
                        />
                      }
                      className="focusable relative h-full min-w-0 rounded border-2 border-transparent px-3 py-2 text-sm leading-tight font-medium wrap-break-word text-white shadow data-pressed:font-bold"
                      style={
                        option.colorIndex !== undefined
                          ? {
                              backgroundColor: `var(--cat-${option.colorIndex})`,
                            }
                          : undefined
                      }
                    >
                      <AnimatePresence initial={false}>
                        {selectedGroupValues.includes(option.value) && (
                          <motion.span
                            key="selected-frame"
                            aria-hidden
                            className="pointer-events-none absolute -inset-0.5 rounded border-2 border-white shadow-xl ring-4 ring-white/80 ring-inset"
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            transition={reduced(
                              springs.press,
                              shouldReduceMotion,
                            )}
                          />
                        )}
                      </AnimatePresence>
                      <OptionLabel label={option.label} />
                    </Toggle>
                  ))}
                </ToggleGroup>
              </ScrollArea>
            </MotionSurface>
          </div>
        )}
      </AnimatePresence>
      <ComposerCanvas
        canvasStore={canvasStore}
        composerStore={composerStore}
        nodes={nodes}
        edges={edges}
        background={<StageBackground background={stageBackground} />}
        hulls={hulls}
        lassoInSelectMode={groupVariable !== null}
        simulation={simulationHandlers}
        onBackgroundTap={handleBackgroundTap}
        onNodeTap={(nodeId, modifiers, source) => {
          void handleNodeTap(nodeId, modifiers, source);
        }}
        onEdgeTap={handleEdgeTap}
        isNodeDisabled={isNodeDisabled}
        onNodeDragEnd={handleNodeDragEnd}
      />
      <EdgeSheet
        resizable
        open={currentEditor !== null}
        onClose={() => composerStore.getState().clearSelection()}
        title={editor?.title ?? ''}
      >
        {editor !== null && editor.sections.length > 1 ? (
          // Both edges of a reciprocal line, one after the other in one
          // scrolling list, each with its own fields and its own buttons.
          <ScrollArea className="min-h-0 flex-1">
            {editor.sections.map((section) => (
              <section
                key={section.entityId}
                aria-label={section.heading}
                className="border-b border-current/10 last:border-b-0"
              >
                {/* Beneath the drawer title (an h2), at the size of a label. */}
                <h3 className="font-heading px-4 pt-4 text-base leading-snug font-bold">
                  {section.heading}
                </h3>
                {renderInspector(editor, section, true)}
              </section>
            ))}
          </ScrollArea>
        ) : (
          editor?.sections.map((section) =>
            renderInspector(editor, section, false),
          )
        )}
      </EdgeSheet>
    </div>
  );
};

export default NetworkComposer;
