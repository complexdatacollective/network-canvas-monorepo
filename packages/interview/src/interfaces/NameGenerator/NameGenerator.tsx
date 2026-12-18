'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'react-redux';

import { ResizableFlexPanel } from '@codaco/fresco-ui/ResizableFlexPanel';
import type { Form, LocalizedString } from '@codaco/protocol-validation';
import {
  type EntityAttributesProperty,
  type EntityPrimaryKey,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import NodeBin from '../../components/NodeBin';
import NodeList from '../../components/NodeList';
import Prompts from '../../components/Prompts';
import { usePrompts } from '../../components/Prompts/usePrompts';
import { StageChrome } from '../../components/StageChrome';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import {
  writeSubmissionResult,
  writeSucceeded,
} from '../../forms/writeSubmissionResult';
import useMediaQuery from '../../hooks/useMediaQuery';
import useNodeLimits from '../../hooks/useNodeLimits';
import { useStageSelector } from '../../hooks/useStageSelector';
import { useStageWording } from '../../localization/useStageWording';
import { getCodebookVariablesForSubjectType } from '../../selectors/protocol';
import {
  getNetworkNodesForPrompt,
  getNetworkNodesForType,
  getPromptAdditionalAttributes,
  getStageNodeCount,
} from '../../selectors/session';
import {
  addNode as addNodeAction,
  addNodeToPrompt as addNodeToPromptAction,
  deleteNode as deleteNodeAction,
} from '../../store/modules/session';
import { type RootState, useAppDispatch } from '../../store/store';
import type { StageProps } from '../../types';
import { requireSingleStageNodeType } from '../../utils/stageNodeType';
import { usePassphrase } from '../Anonymisation/usePassphrase';
import { writesEncryptedValue } from '../Anonymisation/utils';
import { isNetworkNode, promptListDropSound } from '../promptListDrop';
import NodeForm from './components/NodeForm';
import NodePanels from './components/NodePanels';
import QuickNodeForm from './components/QuickNodeForm';
import { PANEL_NODE, PROMPT_LIST_NODE } from './panelAcceptsNode';

type NameGeneratorProps = StageProps<'NameGeneratorQuickAdd' | 'NameGenerator'>;

const NameGenerator = (props: NameGeneratorProps) => {
  const { stage } = props;
  const nodeType = requireSingleStageNodeType(stage);

  const { behaviours, type, panels } = stage;
  // The stage's own words, and Network Canvas's where the stage holds none.
  const wording = useStageWording(stage);

  let quickAdd: string | null = null;
  let addNamePlaceholder: LocalizedString | null = null;
  let form: Form | null = null;

  if (type === 'NameGeneratorQuickAdd') {
    quickAdd = stage.quickAdd;
    addNamePlaceholder = wording.text('addNamePlaceholder');
  }

  if (type === 'NameGenerator') {
    form = stage.form;
  }

  const { isLastPrompt, promptIndex } = usePrompts();
  const { requirePassphrase, unlocked } = usePassphrase();

  const [selectedNode, setSelectedNode] = useState<NcNode | null>(null);
  const [isPanelsOpen, setIsPanelsOpen] = useState(false);

  const minNodes = behaviours?.minNodes ?? 0;
  const maxNodes = behaviours?.maxNodes ?? Number.POSITIVE_INFINITY;

  const stageNodeCount = useStageSelector(getStageNodeCount);
  const newNodeAttributes = useStageSelector(getPromptAdditionalAttributes);
  const nodesForPrompt = useStageSelector(getNetworkNodesForPrompt);
  const codebookForNodeType = useStageSelector(
    getCodebookVariablesForSubjectType,
  );

  const dispatch = useAppDispatch();
  const store = useStore<RootState>();
  const { currentStep, displayedStep } = useCurrentStep();

  // How many new people are being added. Protecting their answers can take a
  // while, and until they are in the network they still count toward the
  // stage's maximum. The ref answers a drop straight away; the state
  // re-renders.
  const addingRef = useRef(0);
  const [addingCount, setAddingCount] = useState(0);

  const useEncryption = useMemo(() => {
    if (
      Object.keys(newNodeAttributes).some(
        (variableId) => codebookForNodeType[variableId]?.encrypted,
      )
    ) {
      return true;
    }

    // Check if the quickAdd variable or form has an encrypted variable
    if (stage.type === 'NameGeneratorQuickAdd') {
      return !!codebookForNodeType[stage.quickAdd]?.encrypted;
    }

    // Check if the form has any variables that are encrypted
    if (stage.type === 'NameGenerator') {
      const formVariables = stage.form.fields.map((field) => field.variable);
      return formVariables.some(
        (variable) => codebookForNodeType[variable]?.encrypted,
      );
    }

    return false;
  }, [stage, codebookForNodeType, newNodeAttributes]);

  useEffect(() => {
    if (useEncryption) {
      requirePassphrase();
    }
  }, [useEncryption, requirePassphrase]);

  // Answers this stage would encrypt can only be taken once the interview's
  // passphrase has been entered.
  const encryptionLocked = useEncryption && !unlocked;

  const addNodeToPrompt = useCallback(
    (
      nodeId: NcNode[EntityPrimaryKey],
      promptAttributes: Record<string, boolean> = {},
    ) =>
      dispatch(
        addNodeToPromptAction({
          nodeId,
          promptAttributes,
          currentStep,
        }),
      ),
    [dispatch, currentStep],
  );

  const deleteNode = useCallback(
    (uid: NcNode[EntityPrimaryKey]) => {
      dispatch(deleteNodeAction(uid));
    },
    [dispatch],
  );

  const dispatchAddNode = useCallback(
    (
      attributes: NcNode[EntityAttributesProperty],
      options?: {
        allowUnknownAttributes?: boolean;
        modelData?: { [entityPrimaryKeyProperty]: NcNode[EntityPrimaryKey] };
      },
    ) => {
      addingRef.current += 1;
      setAddingCount(addingRef.current);
      return dispatch(
        addNodeAction({
          type: nodeType,
          attributeData: attributes,
          // Decided per node rather than by the stage's own fields: a node
          // from a panel's external data can carry encrypted values too.
          useEncryption: writesEncryptedValue(attributes, codebookForNodeType),
          allowUnknownAttributes: options?.allowUnknownAttributes,
          modelData: options?.modelData,
          currentStep,
        }),
      ).finally(() => {
        addingRef.current -= 1;
        setAddingCount(addingRef.current);
      });
    },
    [dispatch, nodeType, codebookForNodeType, currentStep],
  );

  const addNode = useCallback(
    async (attributes: NcNode[EntityAttributesProperty]) =>
      writeSubmissionResult(await dispatchAddNode(attributes)),
    [dispatchAddNode],
  );

  useNodeLimits({
    stageNodeCount,
    minNodes,
    maxNodes,
    minNodesNotice: wording.shown('minNodesNotice'),
    maxNodesNotice: wording.shown('maxNodesNotice'),
    isLastPrompt,
  });

  // People still being added count toward the maximum, so no one else can be
  // added while they finish.
  const maxNodesReached = stageNodeCount + addingCount >= maxNodes;

  // Whether a person already counts toward the stage, as `getStageNodeCount`
  // counts: on any of its prompts. Adding them to this prompt does not raise
  // the count, so the maximum never holds them back.
  const stagePromptIds = useMemo(
    () => new Set<string>(stage.prompts.map((prompt) => prompt.id)),
    [stage.prompts],
  );
  const countsTowardStage = useCallback(
    (node: NcNode) =>
      (node.promptIDs ?? []).some((promptId) => stagePromptIds.has(promptId)),
    [stagePromptIds],
  );

  // Read from the store rather than the render, so a drop sees the people it
  // has already added.
  const alreadyCounted = (id: NcNode[EntityPrimaryKey]) =>
    getNetworkNodesForType(store.getState(), displayedStep).some(
      (networkNode) =>
        networkNode[entityPrimaryKeyProperty] === id &&
        countsTowardStage(networkNode),
    );

  // At the maximum only people new to the stage are held back in the panels.
  const isPanelNodeDisabled = useCallback(
    (node: NcNode) =>
      encryptionLocked || (maxNodesReached && !countsTowardStage(node)),
    [encryptionLocked, maxNodesReached, countsTowardStage],
  );

  // The attributes of a person dropped from a panel, whose external data may
  // have attributes that are not in the codebook.
  const attributesOf = (node: NcNode) => ({
    ...node[entityAttributesProperty],
    ...newNodeAttributes,
  });

  /**
   * Adds the people dropped on the prompt's list: a person already in the
   * network is added to the prompt, and anyone else (from a panel's external
   * data) is added to the network. Resolves whether anyone was added. A drop
   * that needs the passphrase first adds nobody, and a person whose write is
   * refused is not added.
   */
  const handleDropNodes = async (nodes: readonly NcNode[]) => {
    // The passphrase is asked for once, before anyone is added, rather than
    // after some of the people have been.
    const newNodes = nodes.filter((node) => !isNetworkNode(node));
    if (
      newNodes.length > 0 &&
      (encryptionLocked ||
        (!unlocked &&
          newNodes.some((node) =>
            writesEncryptedValue(attributesOf(node), codebookForNodeType),
          )))
    ) {
      requirePassphrase({ remind: true });
      return false;
    }

    let added = false;
    for (const node of nodes) {
      // Only someone the stage does not count yet can take it past its
      // maximum. Read from the store rather than the render, so the people
      // this drop has already added, and those still being added, count.
      if (
        !alreadyCounted(node[entityPrimaryKeyProperty]) &&
        getStageNodeCount(store.getState(), displayedStep) +
          addingRef.current >=
          maxNodes
      ) {
        continue;
      }
      if (isNetworkNode(node)) {
        added =
          writeSucceeded(
            await addNodeToPrompt(
              node[entityPrimaryKeyProperty],
              newNodeAttributes,
            ),
          ) || added;
        continue;
      }

      const result = await dispatchAddNode(attributesOf(node), {
        allowUnknownAttributes: true,
        modelData: {
          [entityPrimaryKeyProperty]: node[entityPrimaryKeyProperty],
        },
      });
      // A refused write stops the drop: the people after it would be
      // refused for the same reason.
      if (!writeSucceeded(result)) return added;
      added = true;
    }
    return added;
  };

  const promptListDropTarget = {
    accepts: [PANEL_NODE],
    announcedName: 'Added Nodes',
    onDrop: handleDropNodes,
    dropSound: promptListDropSound,
  };

  // When a node is tapped, trigger editing. The form decrypts what it shows;
  // until the passphrase is entered, the answers it would encrypt are shown
  // locked and the others can still be changed.
  const handleSelectNode = useCallback(
    (node: NcNode) => {
      if (!form) return;
      setSelectedNode(node);
    },
    [form],
  );

  const clearSelectedNode = useCallback(() => setSelectedNode(null), []);

  // Tapping a node opens it for editing, which only exists when the stage has
  // a form: a quick-add stage has none, and offering the tap anyway gives the
  // node every clickable affordance — pointer cursor, press feedback, a
  // toggle role — for something that does nothing.
  const onNodeTapped = form ? handleSelectNode : undefined;

  const isSmallScreen = useMediaQuery('(max-aspect-ratio: 3/4)');
  const isWideScreen = useMediaQuery('(min-aspect-ratio: 3/2)');

  function defaultBasis() {
    if (isSmallScreen) {
      return 50;
    }
    if (isWideScreen) {
      return 25;
    }
    return 33;
  }

  return (
    <>
      <div className="interface pb-0 portrait:pt-(--interview-top-row)">
        <Prompts />
        {panels ? (
          <ResizableFlexPanel
            storageKey={
              isSmallScreen
                ? 'name-generator-panels-vertical'
                : 'name-generator-panels-horizontal'
            }
            defaultBasis={defaultBasis()}
            breakpoints={[{ value: 25 }, { value: 33 }, { value: 50 }]}
            overrideBasis={isPanelsOpen ? undefined : 0}
            className="min-h-0 w-full flex-1 basis-full"
            aria-label="Resize panel and node list areas"
            orientation={isSmallScreen ? 'vertical' : 'horizontal'}
          >
            {/* The bottom start corner is empty, so the panels run to the
                bottom of the screen. */}
            <NodePanels
              isNodeDisabled={isPanelNodeDisabled}
              onOpenChange={setIsPanelsOpen}
              animationKey={promptIndex}
            />
            <NodeList
              items={nodesForPrompt}
              id="MAIN_NODE_LIST"
              dragSource={{ type: PROMPT_LIST_NODE }}
              dropTarget={promptListDropTarget}
              onItemClick={onNodeTapped}
              animationKey={promptIndex}
              className="flex flex-1 rounded"
              viewportClassName="pb-(--interview-bottom-row-full)"
              testId="node-list"
            />
          </ResizableFlexPanel>
        ) : (
          <div className="flex min-h-0 w-full flex-1 basis-full gap-4">
            <NodeList
              items={nodesForPrompt}
              id="MAIN_NODE_LIST"
              dragSource={{ type: PROMPT_LIST_NODE }}
              dropTarget={promptListDropTarget}
              onItemClick={onNodeTapped}
              animationKey={promptIndex}
              className="flex flex-1 rounded"
              viewportClassName="pb-(--interview-bottom-row-full)"
              testId="node-list"
            />
          </div>
        )}
        {form ? (
          <NodeForm
            selectedNode={selectedNode}
            form={form}
            disabled={maxNodesReached || encryptionLocked}
            onClose={clearSelectedNode}
            addNode={addNode}
          />
        ) : (
          <QuickNodeForm
            disabled={maxNodesReached || encryptionLocked}
            targetVariable={quickAdd!}
            placeholder={addNamePlaceholder!}
            addNode={addNode}
          />
        )}
      </div>
      <StageChrome zone="bottomCentre">
        <NodeBin
          key="node-bin"
          accepts={[PROMPT_LIST_NODE]}
          onDrop={(nodes) => {
            for (const node of nodes) {
              deleteNode(node[entityPrimaryKeyProperty]);
            }
          }}
        />
      </StageChrome>
    </>
  );
};

export default NameGenerator;
