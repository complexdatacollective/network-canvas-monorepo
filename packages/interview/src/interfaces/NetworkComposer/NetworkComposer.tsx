'use client';

import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSelector } from 'react-redux';

import { useAppIntl } from '@codaco/app-i18n/react';
import type { ValidationContext } from '@codaco/fresco-ui/form/store/types';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { reduced, springs } from '@codaco/fresco-ui/motion';
import Node from '@codaco/fresco-ui/Node';
import type { ActivationSource } from '@codaco/fresco-ui/Node';
import OptionLabel from '@codaco/fresco-ui/OptionLabel';
import { usePrefersReducedMotion } from '@codaco/fresco-ui/reducedMotion';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import type { ComposerForm } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  isNetworkComposerStageMetadata,
  type NcNode,
} from '@codaco/shared-consts';

import ConvexHullLayer from '../../canvas/ConvexHullLayer';
import StageBackground from '../../canvas/StageBackground';
import { useAutoLayout } from '../../canvas/useAutoLayout';
import { createCanvasStore } from '../../canvas/useCanvasStore';
import EdgeSheet from '../../components/EdgeSheet';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import { useVariableLabels } from '../../forms/buildVariableLabels';
import { useValidationNetwork } from '../../forms/useValidationNetwork';
import { rejectedWriteMessage } from '../../forms/writeSubmissionResult';
import { useNodeMeasurement } from '../../hooks/useNodeMeasurement';
import { useStageSelector } from '../../hooks/useStageSelector';
import { runtimeMessages } from '../../i18n/runtimeMessages';
import { useResolveLocalizedString } from '../../localization/ProtocolLocalizationProvider';
import {
  getValidationContext,
  selectValidationMetadataForVariable,
  type Subject,
  validationPropsFor,
} from '../../selectors/forms';
import { getCodebookVariablesForSubjectType } from '../../selectors/protocol';
import {
  getNetworkEdges,
  getNetworkNodesForType,
  getStageMetadata,
} from '../../selectors/session';
import { getCodebook } from '../../store/modules/protocol';
import { useAppDispatch } from '../../store/store';
import { useInterviewToast } from '../../toast/useInterviewToast';
import type { StageProps } from '../../types';
import { NAMELESS_NODE } from '../Anonymisation/nodeLabel';
import type { PassphraseNoticeStatus } from '../Anonymisation/PassphraseNotice';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';
import { usePassphrase } from '../Anonymisation/usePassphrase';
import { useProtectedFormValues } from '../Anonymisation/useProtectedFormValues';
import { interfaceMessages } from '../messages';
import ComposerCanvas, { type NodeTapModifiers } from './ComposerCanvas';
import { nextGridPosition } from './gridPlacement';
import type { ActiveGroup, GroupVariable } from './GroupPicker';
import Inspector from './Inspector';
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

type DrawerEditor = {
  kind: 'node' | 'edge';
  entityId: string;
  title: string;
  form: ComposerForm | undefined;
  subject: Subject;
  attributes: NcNode[typeof entityAttributesProperty];
  unavailable?: readonly string[];
  passphraseStatus?: PassphraseNoticeStatus;
};

const NO_ATTRIBUTES: DrawerEditor['attributes'] = {};

const sameEditor = (a: DrawerEditor, b: DrawerEditor) =>
  a.kind === b.kind &&
  a.entityId === b.entityId &&
  a.title === b.title &&
  a.form === b.form &&
  a.subject.entity === b.subject.entity &&
  a.subject.type === b.subject.type &&
  a.attributes === b.attributes &&
  a.unavailable === b.unavailable &&
  a.passphraseStatus === b.passphraseStatus;

const NetworkComposer = (stageProps: NetworkComposerProps) => {
  const intl = useAppIntl();
  const { stage } = stageProps;
  const dispatch = useAppDispatch();
  const { currentStep } = useCurrentStep();
  const shouldReduceMotion = usePrefersReducedMotion();
  const resolve = useResolveLocalizedString();
  // The words every Network Composer shows alike, which the protocol holds
  // as interface text (`interface-text-entries.ts`).
  const toolWords: ComposerToolWords = {
    addNamePlaceholder: intl.formatMessage(
      interfaceMessages.addNamePlaceholder,
    ),
    addPerson: intl.formatMessage(interfaceMessages.composerAddNode),
    automaticLayout: intl.formatMessage(
      interfaceMessages.composerAutomaticLayout,
    ),
    drawConnection: intl.formatMessage(interfaceMessages.composerDrawEdge),
    groups: intl.formatMessage(interfaceMessages.composerGroups),
  };

  const layoutVariable = stage.layoutVariable;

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

  // Derive the quick-add target variable's validation props directly from its
  // codebook definition — AddNodeInput renders its own input and only ever
  // needs `.validation`, so this skips component resolution entirely (see
  // selectValidationMetadataForVariable). A variable with no validation rules
  // renders a genuinely optional field, and an empty submission is a no-op
  // (the pre-existing behaviour, unrelated to codebook validation — no
  // runtime fallback to required). Mirrors QuickNodeForm's rewired quick-add.
  const stageVariables = useStageSelector(getCodebookVariablesForSubjectType);
  const quickAddValidationMetadata = selectValidationMetadataForVariable(
    stageVariables,
    stage.quickAdd,
  );
  const quickAddValidationProps = quickAddValidationMetadata
    ? validationPropsFor(
        quickAddValidationMetadata,
        (text) => resolve(text).text,
      )
    : {};

  // Context-dependent rules (unique, sameAs, differentFrom,
  // greaterThanVariable, etc.) resolve against the live network and this
  // stage's subject — mirror useProtocolForm's ValidationContext. Quick-add
  // only ever creates a new node, so currentEntityId is omitted: there is no
  // entity yet to scope `unique` exclusions or sibling comparisons to.
  // ...and a comparison rule on the quick-add variable names its TARGET, which
  // is one of the node attributes the drawer collects. Those carry the
  // researcher's authored captions, and the participant has read them there, so
  // the popover words its errors exactly as the drawer does rather than falling
  // back to a label-free sentence for the same rule on the same variable. The
  // quick-add variable itself has nothing authored on this stage — no prompts
  // array exists — and the codebook entity-type name is a researcher
  // identifier, so it is deliberately absent.
  const nodeFormVariableLabels = useVariableLabels(
    stage.nodeForm?.fields ?? [],
  );
  const baseValidationContext = useStageSelector(getValidationContext);
  // A new person, so the rules read only the others' stored answers.
  const { context: quickAddValidationNetwork } = useValidationNetwork(
    baseValidationContext,
    baseValidationContext.stageSubject,
    [stage.quickAdd],
    undefined,
  );
  const quickAddValidationContext: ValidationContext | undefined =
    baseValidationContext.stageSubject
      ? {
          codebook: baseValidationContext.codebook,
          ...quickAddValidationNetwork,
          stageSubject: baseValidationContext.stageSubject,
          variableLabels: nodeFormVariableLabels,
        }
      : undefined;

  // Names added here, and values edited in the drawer, are stored encrypted
  // when their variables are marked encrypted, which needs the interview's
  // key to be in force.
  const quickAddEncrypted = !!stageVariables[stage.quickAdd]?.encrypted;
  const writesEncrypted =
    quickAddEncrypted ||
    (stage.nodeForm?.fields ?? []).some(
      (field) => !!stageVariables[field.variable]?.encrypted,
    );
  const { unlocked, requirePassphrase } = usePassphrase();
  const addNodeLocked = quickAddEncrypted && !unlocked;
  const { showToast } = useInterviewToast();

  useEffect(() => {
    if (writesEncrypted) requirePassphrase();
  }, [writesEncrypted, requirePassphrase]);

  const [canvasStore] = useState(() => createCanvasStore());
  const [composerStore] = useState(() => createComposerStore());
  const [undoStore] = useState(() => createUndoStore());

  const actions = useComposerActions({
    subjectType: stage.subject.type,
    quickAdd: stage.quickAdd,
    layoutVariable: stage.layoutVariable,
    useEncryption: quickAddEncrypted,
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
  const selectedEdgeId = useComposerStore(
    composerStore,
    (s) => s.selectedEdgeId,
  );
  const currentTool = useComposerStore(composerStore, (s) => s.activeTool);

  // Sync node positions from Redux into the canvas store.
  // In automatic mode, only initialise new nodes — the simulation owns positions.
  useEffect(() => {
    if (layoutMode === 'AUTOMATIC') {
      canvasStore.getState().syncNewFromNodes(nodes, layoutVariable);
    } else {
      canvasStore.getState().syncFromNodes(nodes, layoutVariable);
    }
  }, [nodes, layoutVariable, canvasStore, layoutMode]);

  // Measure the rendered node size off-screen so the auto-layout collision radius
  // tracks the live --theme-root-size scaling (mirrors the Sociogram).
  const { nodeWidth, measurementContainer } = useNodeMeasurement({
    component: <Node size="sm" />,
  });

  // The categorical variable configured for convex-hull groups, with its
  // options; null when unset, missing from the codebook, or not categorical.
  const nodeVariables = codebook?.node?.[stage.subject.type]?.variables ?? {};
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
    layoutVariable,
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
    async (name: string) => {
      try {
        await actions.createNodeAt(name, nextGridPosition);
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
    [actions, showToast, intl],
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
        pendingEdgeSource,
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

      if (pendingEdgeSource === null) {
        // Arm: the first node tapped enters the linking state.
        setPendingEdgeSource(tappedId);
        return;
      }

      if (pendingEdgeSource === tappedId) {
        // Cancel: tapping the same node clears the pending source.
        setPendingEdgeSource(null);
        return;
      }

      // Complete: tap on a different node — toggle the edge undo-aware.
      const source = pendingEdgeSource;
      setPendingEdgeSource(null);
      await actions.toggleEdge(source, tappedId, edgeType);
    },
    [composerStore, actions],
  );

  const handleEdgeTap = useCallback(
    (edgeId: string) => {
      rootRef.current?.focus();
      const { activeTool, selectEdge } = composerStore.getState();
      if (activeTool.kind !== 'select') return;
      selectEdge(edgeId);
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
          selectedEdgeId: edgeId,
          deselectDeleted,
        } = composerStore.getState();
        if (nodeIds.size > 0) {
          const ids = [...nodeIds];
          deleteEntities(ids, () => actions.deleteNodesById(ids));
          deselectDeleted();
        } else if (edgeId !== null) {
          deleteEntities([edgeId], () => actions.deleteEdgeById(edgeId));
          deselectDeleted();
        }
      }
    },
    [composerStore, undoStore, actions, deleteEntities],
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

  // The drawer shows and edits plaintext, so it is read through the
  // passphrase. Its title is the person's label, which decrypts what it
  // shows itself.
  const drawerFields = useMemo(
    () => stage.nodeForm?.fields ?? [],
    [stage.nodeForm],
  );
  const selectedNodeLabel = useNodeLabel(selectedNode ?? undefined);
  const selectedNodeValues = useProtectedFormValues(
    selectedNode,
    drawerFields,
    stageVariables,
  );
  const selectedNodePassphraseStatus: PassphraseNoticeStatus | undefined =
    selectedNodeValues.status === 'ready'
      ? undefined
      : selectedNodeValues.status;

  const selectedEdge =
    selectedEdgeId !== null
      ? (edges.find((e) => e[entityPrimaryKeyProperty] === selectedEdgeId) ??
        null)
      : null;

  const selectedEdgeFormEntry =
    selectedEdge !== null
      ? ((stage.edges ?? []).find(
          (ed) => ed.subject.type === selectedEdge.type,
        ) ?? null)
      : null;

  // The drawer opens for any single node or edge selection — even when there is
  // no form to edit (it then shows an empty state).
  const currentEditor: DrawerEditor | null = (() => {
    if (selectedNode !== null) {
      const ready =
        selectedNodeValues.status === 'ready' ? selectedNodeValues : undefined;
      const attributes = ready?.values ?? NO_ATTRIBUTES;
      return {
        kind: 'node',
        entityId: selectedNode[entityPrimaryKeyProperty],
        title: selectedNodeLabel ?? '',
        form: stage.nodeForm,
        subject: stage.subject,
        attributes,
        unavailable: ready?.unavailable,
        passphraseStatus: selectedNodePassphraseStatus,
      };
    }
    if (selectedEdge !== null) {
      return {
        kind: 'edge',
        entityId: selectedEdge[entityPrimaryKeyProperty],
        // An edge an earlier stage drew, of a type this stage does not draw.
        title: selectedEdgeFormEntry
          ? resolve(selectedEdgeFormEntry.label).text
          : intl.formatMessage(runtimeMessages.connection),
        form: selectedEdgeFormEntry?.form,
        subject: { entity: 'edge', type: selectedEdge.type },
        attributes: selectedEdge[entityAttributesProperty],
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
        quickAddTargetVariable={stage.quickAdd}
        onAddNode={handleAddNode}
        addNodeLocked={addNodeLocked}
        quickAddValidationProps={quickAddValidationProps}
        quickAddValidationContext={quickAddValidationContext}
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
        onNodeDragEnd={handleNodeDragEnd}
      />
      <EdgeSheet
        resizable
        open={currentEditor !== null}
        onClose={() => composerStore.getState().clearSelection()}
        title={
          editor?.kind === 'node' && editor.title === '' ? (
            // A node whose Label comes out blank: the heading shows nothing,
            // but the sheet it names keeps a name.
            <span className="sr-only" lang="en">
              {NAMELESS_NODE}
            </span>
          ) : (
            (editor?.title ?? '')
          )
        }
      >
        {editor !== null && (
          <Inspector
            key={editor.entityId}
            entityId={editor.entityId}
            form={editor.form}
            subject={editor.subject}
            attributes={editor.attributes}
            unavailable={editor.unavailable}
            passphraseStatus={editor.passphraseStatus}
            onSave={(id, data) =>
              editor.kind === 'node'
                ? actions.updateNodeAttributes(id, data, `node-attr:${id}`)
                : actions.updateEdgeAttributes(id, data, `edge-attr:${id}`)
            }
            onDelete={(id) => {
              if (editor.kind === 'node') {
                deleteEntities([id], () => actions.deleteNodeById(id));
              } else {
                deleteEntities([id], () => actions.deleteEdgeById(id));
              }
              composerStore.getState().deselectDeleted();
            }}
            guardDraft={composerStore.getState().guardDraft}
            overtakenEditNotice={intl.formatMessage(
              interfaceMessages.overtakenEditNotice,
            )}
          />
        )}
      </EdgeSheet>
    </div>
  );
};

export default NetworkComposer;
