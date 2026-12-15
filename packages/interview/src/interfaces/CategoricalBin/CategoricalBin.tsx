'use client';
import { AnimatePresence, motion } from 'motion/react';
import type { ComponentProps } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSelector, useStore } from 'react-redux';

import { commonMessages } from '@codaco/app-i18n/common';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import Field from '@codaco/fresco-ui/form/Field/Field';
import InputField from '@codaco/fresco-ui/form/fields/InputField';
import type { ValidationContext } from '@codaco/fresco-ui/form/store/types';
import { exitTween, stagger } from '@codaco/fresco-ui/motion';
import UINode from '@codaco/fresco-ui/Node';
import OptionLabel from '@codaco/fresco-ui/OptionLabel';
import {
  CATEGORICAL_BIN_MAX_BINS,
  type Stage,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { codebookTypeIndex } from '../../analytics/codebookTypeIndex';
import { useTrack } from '../../analytics/useTrack';
import BinPrompts from '../../components/BinPrompts';
import BinSelectAnnouncer from '../../components/BinSelectAnnouncer';
import NodeDrawer from '../../components/NodeDrawer';
import PassphraseEntry from '../../components/PassphraseEntry';
import { usePrompts } from '../../components/Prompts/usePrompts';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import {
  useDynamicValueSources,
  withDynamicValueEntities,
} from '../../dynamicValues/DynamicValueScope';
import { buildVariableLabels } from '../../forms/buildVariableLabels';
import { shownLabel } from '../../forms/ProtocolField';
import { useValidationNetwork } from '../../forms/useValidationNetwork';
import {
  writeFailureMessage,
  writeSubmissionResult,
} from '../../forms/writeSubmissionResult';
import { useBinSelection } from '../../hooks/useBinSelection';
import useCompletePlacement from '../../hooks/useCompletePlacement';
import { useCustomShapeSvgs } from '../../hooks/useCustomShapeSvgs';
import { useStageSelector } from '../../hooks/useStageSelector';
import {
  type ResolvedProtocolText,
  useResolveLocalizedString,
  useResolveLocalizedStringIn,
} from '../../localization/ProtocolLocalizationProvider';
import { useStageWording } from '../../localization/useStageWording';
import {
  getValidationContext,
  selectValidationMetadataForVariable,
  validationPropsFor,
} from '../../selectors/forms';
import { getCodebookVariablesForSubjectType } from '../../selectors/protocol';
import {
  getNetworkNodesForType,
  getNodeColorSelector,
  getNodeTypeDefinition,
  resolveNodeShape,
} from '../../selectors/session';
import { useInteractionSound } from '../../sounds/InteractionSounds';
import { getCodebook } from '../../store/modules/protocol';
import { updateNode } from '../../store/modules/session';
import { type RootState, useAppDispatch } from '../../store/store';
import { useInterviewToast } from '../../toast/useInterviewToast';
import type { StageProps } from '../../types';
import {
  decryptInScope,
  getDecryptionScope,
  readEncryptedAttribute,
} from '../Anonymisation/decryptionScope';
import {
  NAMELESS_NODE,
  NAMELESS_NODE_IN_SENTENCE,
} from '../Anonymisation/nodeLabel';
import { useCachedOutcomes } from '../Anonymisation/useDecryptionScope';
import {
  useNodeLabel,
  useNodeLabelEncryption,
  useNodeLabeller,
} from '../Anonymisation/useNodeLabel';
import { usePassphrase } from '../Anonymisation/usePassphrase';
import CategoricalBinItem, {
  BIN_NODE_DRAG_SOURCE,
} from './components/CategoricalBinItem';
import { useCategoricalBins } from './useCategoricalBins';

type CategoricalBinStageProps = StageProps<'CategoricalBin'>;

const CAT_COLOR_VARS = Array.from(
  { length: CATEGORICAL_BIN_MAX_BINS },
  (_, index) => `var(--cat-${index + 1})`,
);

const binsContainerVariants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: {
      staggerChildren: stagger.tight,
      when: 'beforeChildren' as const,
    },
  },
  exit: { opacity: 0, transition: exitTween },
};

const getCatColor = (index: number) => {
  if (index < 0) return null;
  return CAT_COLOR_VARS[index % CAT_COLOR_VARS.length]!;
};

type CategoricalBinPrompts = Extract<
  Stage,
  { type: 'CategoricalBin' }
>['prompts'][number];

type OtherResponseProps = Pick<
  ComponentProps<typeof UINode>,
  'color' | 'shape'
> & {
  node: NcNode;
  variable: string;
  /** The question, resolved where the person was dropped. */
  label: ResolvedProtocolText;
  validationProps: ReturnType<typeof validationPropsFor>;
  /** The person's current answer, when it can be shown. */
  initialValue?: string;
};

/**
 * The "other" dialog's question about the person dropped. Queued dialog
 * children subscribe themselves, so the placeholder and fallback label follow
 * a locale switch while the participant keeps their entered answer, and the
 * stored answers the question's rules compare with are read as they are now.
 * When reading them needs the passphrase, it is asked for here: the
 * navigation can't be reached while the dialog is open.
 */
function OtherResponse({
  node,
  color,
  shape,
  variable,
  label,
  validationProps,
  initialValue,
}: OtherResponseProps) {
  const nodeId = node[entityPrimaryKeyProperty];
  // Base pieces of the validation context useProtocolForm builds for every
  // other Field (codebook + network + this stage's subject), scoped to the
  // dropped node via currentEntityId.
  const baseValidationContext = useStageSelector(getValidationContext);
  const { contextFor: validationNetworkFor, passphraseNeeded } =
    useValidationNetwork(
      baseValidationContext,
      baseValidationContext.stageSubject,
      [variable],
      nodeId,
    );
  const validationNetwork = validationNetworkFor(variable);
  const labelText = label.text;

  // Context-dependent rules (unique, sameAs, differentFrom,
  // greaterThanVariable, etc.) resolve against the entity being edited and
  // the live network — mirror useProtocolForm's ValidationContext, scoped
  // to this dropped node via currentEntityId so e.g. `unique` excludes the
  // node's own previous value and `differentFrom`/`sameAs` can read a
  // sibling attribute already recorded on this same node.
  // stageSubject is only ever null for stage types that carry no subject
  // at all (Information/Anonymisation/NarrativePedigree);
  // CategoricalBin always has a node subject, so the undefined fallback
  // here is defensive only.
  const validationContext = useMemo<ValidationContext | undefined>(
    () =>
      baseValidationContext.stageSubject
        ? {
            codebook: baseValidationContext.codebook,
            ...validationNetwork,
            stageSubject: baseValidationContext.stageSubject,
            currentEntityId: nodeId,
            // …and the same comparison rule must word its error the same way
            // here as it does in a form. The one variable this dialog asks
            // about has exactly one piece of authored, participant-facing
            // text — the prompt rendered as the field's label below. The
            // node's own label is deliberately not a source: it is the name
            // the participant typed, not something the researcher authored.
            variableLabels: buildVariableLabels([
              { variable, label: labelText },
            ]),
          }
        : undefined,
    [baseValidationContext, validationNetwork, nodeId, variable, labelText],
  );

  return (
    <>
      <PassphraseEntry needed={passphraseNeeded} />
      <div className="flex items-start gap-4">
        <div className="shrink-0">
          <OtherResponseNode node={node} color={color} shape={shape} />
        </div>
        <Field
          // A node, so the label's markdown is rendered with any value in it
          // kept out of the markdown and marked out, as in a form.
          label={shownLabel(label)}
          component={InputField}
          name={variable}
          nameMode="opaque"
          {...validationProps}
          validationContext={validationContext}
          // A person already in "other" edits their answer rather than
          // starting again, so saving unchanged keeps it.
          initialValue={initialValue}
          autoFocus
        />
      </div>
    </>
  );
}

// Labelled as everywhere else the person is shown, so a protected name is
// decrypted rather than shown as stored.
function OtherResponseNode({
  node,
  ...props
}: Omit<ComponentProps<typeof UINode>, 'label'> & { node: NcNode }) {
  const label = useNodeLabel(node);
  return (
    <UINode
      {...props}
      label={label}
      {...(label === '' && { ariaLabel: NAMELESS_NODE })}
    />
  );
}

const CategoricalBin = ({ stage }: CategoricalBinStageProps) => {
  const selectMode = stage.behaviours?.interactionMode === 'select';
  const [expandedBinIndex, setExpandedBinIndex] = useState<number | null>(null);
  const track = useTrack();
  const { play: playSound } = useInteractionSound();
  const codebook = useSelector(getCodebook);
  const previousExpandedRef = useRef<number | null>(null);

  useEffect(() => {
    const previous = previousExpandedRef.current;
    if (expandedBinIndex !== null && previous === null) {
      track('bin_expanded', { bin_index: expandedBinIndex });
    } else if (expandedBinIndex === null && previous !== null) {
      track('bin_collapsed', { bin_index: previous });
    } else if (
      expandedBinIndex !== null &&
      previous !== null &&
      expandedBinIndex !== previous
    ) {
      track('bin_collapsed', { bin_index: previous });
      track('bin_expanded', { bin_index: expandedBinIndex });
    }
    previousExpandedRef.current = expandedBinIndex;
  }, [expandedBinIndex, track]);

  // Collapse expanded bin on document-level click or Escape press, so the wrapping
  // container doesn't need an interactive role.
  useEffect(() => {
    if (expandedBinIndex === null) return undefined;
    const collapse = () => setExpandedBinIndex(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') collapse();
    };
    document.addEventListener('click', collapse);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', collapse);
      document.removeEventListener('keydown', onKey);
    };
  }, [expandedBinIndex]);

  const { prompt } = usePrompts<CategoricalBinPrompts>();
  const { id, variable } = prompt;

  const { bins, uncategorisedNodes } = useCategoricalBins();
  const stageNodes = useStageSelector(getNetworkNodesForType);
  const { focalNode, settling, choose, advanceFrom } = useBinSelection({
    enabled: selectMode,
    nodes: stageNodes,
    unplacedNodes: uncategorisedNodes,
    sortRules: prompt.bucketSortOrder,
  });
  const focalName = useNodeLabel(focalNode);

  useCompletePlacement({
    unplacedCount: uncategorisedNodes.length,
    required: stage.behaviours?.requireCompletePlacement,
    notice: useStageWording(stage).shown('unplacedNodesNotice'),
  });

  // Reset expanded bin when prompt changes. Compared during render so the new
  // prompt is never painted with the previous prompt's bin still expanded.
  const [expandedPromptId, setExpandedPromptId] = useState(id);
  // The bin whose panel last closed back into its circle. That circle has to
  // know, so that its corners animate (see CategoricalBinItem). Worked out
  // during render, like the reset above, so the circle knows from its first
  // render.
  const [shownExpandedIndex, setShownExpandedIndex] =
    useState(expandedBinIndex);
  const [closingBinIndex, setClosingBinIndex] = useState<number | null>(null);
  if (expandedPromptId !== id) {
    setExpandedPromptId(id);
    setExpandedBinIndex(null);
    // A new prompt's bins are new circles, not the old prompt's panel closing.
    setShownExpandedIndex(null);
    setClosingBinIndex(null);
  } else if (shownExpandedIndex !== expandedBinIndex) {
    setShownExpandedIndex(expandedBinIndex);
    setClosingBinIndex(shownExpandedIndex);
  }

  const hasExpanded = expandedBinIndex !== null;

  const circleCount = hasExpanded ? bins.length - 1 : bins.length;

  // The expanded bin is rendered as a sibling of .catbin-inflow (not inside
  // it) so its position:absolute anchors to .catbin-circles. If it sat
  // inside .catbin-inflow, the container-type:size on .catbin-inflow would
  // make .catbin-inflow itself the containing block — and the panel would
  // be confined to the (shrunken) in-flow area instead of the full one.
  const expandedBin =
    expandedBinIndex !== null ? bins[expandedBinIndex] : undefined;

  const dispatch = useAppDispatch();
  const store = useStore<RootState>();
  const { currentStep } = useCurrentStep();
  const { openDialog } = useDialog();
  const nodeColor = useStageSelector(getNodeColorSelector);
  const nodeTypeDefinition = useStageSelector(getNodeTypeDefinition);
  const shapeSvgs = useCustomShapeSvgs();
  const stageVariables = useStageSelector(getCodebookVariablesForSubjectType);
  const intl = useAppIntl();
  const { unlocked, requirePassphrase, lockedNotice } = usePassphrase();
  const { showToast } = useInterviewToast();

  // A refused write leaves the person where they were; say why.
  const committed = (
    updateResult: Parameters<typeof writeFailureMessage>[0],
  ) => {
    const failure = writeFailureMessage(updateResult);
    if (!failure) return true;
    showToast({
      description: intl.formatMessage(failure),
      variant: 'destructive',
      anchor: 'forward',
    });
    return false;
  };
  const resolve = useResolveLocalizedString();
  const resolveIn = useResolveLocalizedStringIn();
  const dynamicValueSources = useDynamicValueSources();
  const labelNode = useNodeLabeller(useCachedOutcomes());
  const labelEncryption = useNodeLabelEncryption();

  // The label a node shows, waiting for every encrypted answer it shows that
  // is still decrypting (such as just after the passphrase is entered), since
  // the dialog's question is resolved once and would otherwise name the lock
  // for as long as it is open.
  const readNodeLabel = async (node: NcNode) => {
    // oxlint-disable-next-line typescript/unbound-method -- the scope registry is keyed by this exact function, so it cannot be wrapped; Redux's getState does not read `this`
    const scope = getDecryptionScope(store.getState);
    if (scope) {
      await Promise.all(
        labelEncryption(node).map((value) => decryptInScope(scope, value)),
      );
    }
    return labelNode(node);
  };

  const readOtherAnswer = async (node: NcNode, otherVariable: string) => {
    const stored = node[entityAttributesProperty][otherVariable];
    // A string is a plaintext answer even under an encrypted variable, such
    // as one written by external data.
    if (typeof stored === 'string') return stored;
    if (!stageVariables[otherVariable]?.encrypted) return undefined;
    const encrypted = readEncryptedAttribute(
      node,
      otherVariable,
      stageVariables,
    );
    // oxlint-disable-next-line typescript/unbound-method -- the scope registry is keyed by this exact function, so it cannot be wrapped; Redux's getState does not read `this`
    const scope = getDecryptionScope(store.getState);
    if (encrypted?.status !== 'encrypted' || !scope) return undefined;
    const outcome = await decryptInScope(scope, encrypted.value);
    return outcome.readable ? outcome.plaintext : undefined;
  };

  const handleDropNode = async (node: NcNode, binIndex: number) => {
    const nodeId = node[entityPrimaryKeyProperty];
    const bin = bins[binIndex]!;
    // The bin they are in now, read from their stored answer so that a move
    // made after coming back to the stage still counts as a move.
    const previousIndex = bins.findIndex((candidate) =>
      candidate.nodes.some(
        (binNode) => binNode[entityPrimaryKeyProperty] === nodeId,
      ),
    );
    // Every placement the session stored, by drag or by selection, sounds
    // once. A drag is heard through the bin's drop sound, which plays once
    // this resolves that the placement was saved (for the "other" bin, once
    // its question is answered); a placement by selection is heard here. The
    // answer behind it is an ordinary update, which makes no sound of its own.
    const recordCommittedDrop = () => {
      if (selectMode) playSound('toggle-on');
      if (previousIndex === -1) {
        track('node_binned', {
          node_id: nodeId,
          node_type_index: codebookTypeIndex(codebook, 'node', node.type),
          bin_index: binIndex,
          interaction_mode: selectMode ? 'select' : 'drag',
        });
      } else if (previousIndex !== binIndex) {
        track('node_rebinned', {
          node_id: nodeId,
          node_type_index: codebookTypeIndex(codebook, 'node', node.type),
          from_bin_index: previousIndex,
          to_bin_index: binIndex,
          interaction_mode: selectMode ? 'select' : 'drag',
        });
      }
    };

    // If the node is being dropped into the 'other' bin, show a dialog to
    // specify the value for the other variable. The schema's prompt union
    // proves otherVariablePrompt exists whenever otherVariable is set.
    if (bin.isOther && prompt.otherVariable !== undefined) {
      const { otherVariable, otherVariablePrompt, otherOptionLabel } = prompt;
      // An answer that would be encrypted is not asked for until it could be
      // saved.
      if (stageVariables[otherVariable]?.encrypted && !unlocked) {
        requirePassphrase();
        showToast({
          description: intl.formatMessage(lockedNotice),
          variant: 'info',
          anchor: 'forward',
        });
        return false;
      }

      // Derive the other variable's validation props directly from its
      // codebook definition — the other-input renders its own Field/component
      // and only ever needs `.validation`, so this skips component
      // resolution entirely (see selectValidationMetadataForVariable). A
      // variable with no validation rules renders a genuinely optional field.
      const otherValidationMetadata = selectValidationMetadataForVariable(
        stageVariables,
        otherVariable,
      );
      const otherValidationProps = otherValidationMetadata
        ? validationPropsFor(
            otherValidationMetadata,
            (text) => resolve(text).text,
          )
        : {};

      // The question is about the node just dropped, so it can name it as
      // its card does.
      const nodeLabel = await readNodeLabel(node);
      const otherPromptLabel = resolveIn(
        otherVariablePrompt,
        dynamicValueSources &&
          withDynamicValueEntities(dynamicValueSources, {
            attributes: { node: node[entityAttributesProperty] },
            labels: { node: nodeLabel },
            ids: { node: node[entityPrimaryKeyProperty] },
            types: { node: node.type },
          }),
      );

      // The current answer is shown for editing, so confirming the dialog
      // never blanks it. An encrypted one is decrypted with the key in force;
      // one that can't be read is left out.
      const currentOtherAnswer = await readOtherAnswer(node, otherVariable);
      // A stored answer that can't be read (such as legacy ciphertext) is
      // kept unless a new one is typed, since it can never be written back.
      const storedOtherAnswer = node[entityAttributesProperty][otherVariable];
      const keepsUnreadableAnswer =
        currentOtherAnswer === undefined &&
        storedOtherAnswer !== undefined &&
        storedOtherAnswer !== null;

      const result = await openDialog({
        type: 'form',
        title: <OptionLabel label={resolve(otherOptionLabel).text} />,
        children: (
          <OtherResponse
            node={node}
            color={nodeColor}
            shape={
              nodeTypeDefinition
                ? resolveNodeShape(
                    nodeTypeDefinition,
                    node[entityAttributesProperty],
                    shapeSvgs,
                  )
                : undefined
            }
            variable={otherVariable}
            label={otherPromptLabel}
            validationProps={otherValidationProps}
            initialValue={currentOtherAnswer}
          />
        ),
        intent: 'default',
        // Worded by the protocol's Save, as the Family Pedigree's forms are.
        submitLabel: <AppMessage message={commonMessages.save} />,
        // Saving inside the dialog means a refused save keeps it open with
        // the answer as typed and the reason shown, ready to retry.
        onSubmit: async (values) => {
          const otherValue = values[otherVariable];
          const typed = typeof otherValue === 'string' ? otherValue : '';
          return writeSubmissionResult(
            await dispatch(
              updateNode({
                nodeId,
                attributePatch: {
                  set:
                    keepsUnreadableAnswer && typed === ''
                      ? {}
                      : { [otherVariable]: typed },
                  unset: [variable],
                },
                currentStep,
              }),
            ),
          );
        },
      });

      // The dialog only resolves with values once they have been saved.
      if (!result) return false;

      recordCommittedDrop();
      return true;
    }
    // Only the 'other' bin (handled above) has a null value; a regular bin
    // always carries a concrete option value.
    if (bin.value === null) return false;

    const updateResult = await dispatch(
      updateNode({
        nodeId,
        attributePatch: {
          set: { [variable]: [bin.value] },
          unset:
            prompt.otherVariable !== undefined ? [prompt.otherVariable] : [],
        },
        currentStep,
      }),
    );

    if (!committed(updateResult)) return false;

    recordCommittedDrop();
    return true;
  };

  /**
   * Places the people dropped on a bin, one after another. The "other" bin
   * asks its question about each of them in turn, and cancelling the
   * question for a person leaves that person where they were. Resolves
   * whether anyone was placed.
   */
  const handleDropNodes = async (
    nodes: readonly NcNode[],
    binIndex: number,
  ) => {
    let placed = false;
    for (const node of nodes) {
      placed = (await handleDropNode(node, binIndex)) || placed;
    }
    return placed;
  };

  /**
   * Places the focal person in a bin when the participant taps it in select
   * mode, then moves on. Tapping the bin they are already in lets go of them;
   * cancelling the "other" question leaves them focal and unplaced.
   */
  const handleSelectBin = async (binIndex: number) => {
    const node = focalNode;
    if (!node) return false;
    const nodeId = node[entityPrimaryKeyProperty];
    const holdsNode = (bin: (typeof bins)[number]) =>
      bin.nodes.some((binNode) => binNode[entityPrimaryKeyProperty] === nodeId);
    // Only a person in this bin alone has nothing to change: one with several
    // answers still has them narrowed to this bin, as a drop does. The "other"
    // bin asks again, so its answer can be edited, as a drop there does.
    const onlyHere =
      holdsNode(bins[binIndex]!) &&
      bins.every((bin, index) => index === binIndex || !holdsNode(bin));
    if (onlyHere && !bins[binIndex]!.isOther) {
      advanceFrom(node);
      return false;
    }
    const placed = await handleDropNode(node, binIndex);
    if (placed) advanceFrom(node);
    return placed;
  };

  const selectFor = (binIndex: number) =>
    selectMode
      ? {
          // A person whose label is blank is named in plain words.
          focalName: focalNode
            ? focalName || NAMELESS_NODE_IN_SENTENCE
            : undefined,
          focalNodeId: focalNode?.[entityPrimaryKeyProperty],
          onSelect: () => handleSelectBin(binIndex),
          onChoose: choose,
        }
      : undefined;

  return (
    <div
      data-testid="categorical-bin-interface"
      // The bins end above the whole bottom row, so they move up out of the
      // open drawer's way rather than going under it.
      className="interface overflow-hidden pb-(--interview-bottom-row-full) transition-[padding-bottom] duration-300 ease-out motion-reduce:transition-none portrait:pt-(--interview-top-row)"
    >
      <BinPrompts focalNode={focalNode} />
      <div className="flex min-h-0 w-full flex-1 flex-col items-center gap-2">
        <div className="catbin-outer min-h-0 w-full flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={id}
              className="catbin-circles size-full"
              data-expanded={hasExpanded || undefined}
              variants={binsContainerVariants}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              {expandedBin && expandedBinIndex !== null && (
                <CategoricalBinItem
                  // Key includes the index so React unmounts + remounts when a
                  // different bin is expanded. With a constant key, props would
                  // just update — but the inner motion.div's layoutId derives
                  // from the index, so it would change mid-component-life and
                  // motion would lose the layoutId transition (panel never
                  // appears after switching between expanded bins).
                  key={`expanded-${expandedBinIndex}`}
                  index={expandedBinIndex}
                  label={expandedBin.label}
                  isExpanded
                  onToggleExpand={() => setExpandedBinIndex(null)}
                  catColor={getCatColor(expandedBinIndex)}
                  onDropNodes={(nodes) =>
                    handleDropNodes(nodes, expandedBinIndex)
                  }
                  select={selectFor(expandedBinIndex)}
                  nodes={expandedBin.nodes}
                  flowOrdinal={undefined}
                />
              )}
              <div className="catbin-inflow">
                {/* .catbin-inflow is the size query container; .catbin-grid is
									the actual grid descendant where @container catbin rules
									match and where data-count drives the lookup. */}
                <div className="catbin-grid" data-count={circleCount}>
                  {bins.map((bin, index) => {
                    if (index === expandedBinIndex) return null;
                    // 1-based ordinal among in-flow (non-expanded) bins.
                    // Drives CSS ragged-row centring via [data-flow-index="N"].
                    const flowOrdinal =
                      expandedBinIndex !== null && expandedBinIndex < index
                        ? index
                        : index + 1;
                    return (
                      <CategoricalBinItem
                        key={index}
                        index={index}
                        label={bin.label}
                        isExpanded={false}
                        isClosingFromPanel={index === closingBinIndex}
                        onToggleExpand={() => setExpandedBinIndex(index)}
                        catColor={getCatColor(index)}
                        onDropNodes={(nodes) => handleDropNodes(nodes, index)}
                        select={selectFor(index)}
                        nodes={bin.nodes}
                        flowOrdinal={flowOrdinal}
                      />
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
        {selectMode && (
          <BinSelectAnnouncer
            node={focalNode}
            settling={settling}
            promptId={prompt.id}
          />
        )}
        <NodeDrawer
          nodes={uncategorisedNodes}
          // In select mode the participant taps people instead of dragging them.
          dragSource={selectMode ? undefined : BIN_NODE_DRAG_SOURCE}
          collapsible={!selectMode}
          selectedNodeId={focalNode?.[entityPrimaryKeyProperty]}
          onNodeClick={selectMode ? choose : undefined}
          selectionKey={prompt.id}
        />
      </div>
    </div>
  );
};

export default CategoricalBin;
