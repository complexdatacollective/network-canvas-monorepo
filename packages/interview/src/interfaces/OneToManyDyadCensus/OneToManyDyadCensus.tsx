'use client';

import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';

import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import type { NodeTypeSortRule } from '@codaco/protocol-validation';
import {
  edgeTypeAllowsEndpoints,
  isDirectedEdgeType,
} from '@codaco/protocol-validation/edge-type-rules';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';
import { findEdge } from '@codaco/shared-consts/edge-identity';

import { useTrack } from '../../analytics/useTrack';
import { ConnectedMotionNode } from '../../components/ConnectedNode';
import NodeList from '../../components/NodeList';
import Panel from '../../components/Panel';
import Prompts from '../../components/Prompts';
import { usePrompts } from '../../components/Prompts/usePrompts';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import { DynamicValueEntity } from '../../dynamicValues/DynamicValueScope';
import { useValuesUntilExit } from '../../dynamicValues/useValuesUntilExit';
import useBeforeNext from '../../hooks/useBeforeNext';
import useCensusPromptNavigation from '../../hooks/useCensusPromptNavigation';
import useNodeTypeSortedList, {
  useNodeTypeStepOrder,
} from '../../hooks/useNodeTypeSortedList';
import { useStageSelector } from '../../hooks/useStageSelector';
import {
  getNetworkEdges,
  getNetworkNodesForType,
} from '../../selectors/session';
import { getCodebook } from '../../store/modules/protocol';
import { toggleEdge } from '../../store/modules/session';
import { useAppDispatch } from '../../store/store';
import type { StageProps } from '../../types';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';

type OneToManyDyadCensusProps = StageProps<'OneToManyDyadCensus'>;

function OneToManyDyadCensus(props: OneToManyDyadCensusProps) {
  const {
    stage: {
      subject: { types: subjectTypes },
      behaviours: { removeAfterConsideration: removeSetting },
      prompts,
    },
  } = props;

  const { currentStep: stageStep } = useCurrentStep();

  // Records the direction of the navigation that crosses a prompt boundary so
  // the prompt change can seed the focal node: forward entry starts at the
  // first focal node, backward entry resumes at the last (#668).
  const [crossingDirection, setCrossingDirection] = useState<
    'forwards' | 'backwards'
  >('forwards');

  // The ScrollArea viewport uses overflow-auto which clips nodes during
  // layoutId animations across the Surface boundary. Temporarily switch to
  // overflow-visible while the animation is in flight, then restore scrolling.
  // A prompt's people animate in as it opens, the first one included.
  const [isTransitioning, setIsTransitioning] = useState(true);

  const dispatch = useAppDispatch();

  const {
    prompt: {
      createEdge,
      focalRole,
      bucketSortOrder,
      bucketNodeTypeOrder,
      binSortOrder,
      binNodeTypeOrder,
    },
    promptIndex,
  } = usePrompts<{
    createEdge: string;
    focalRole?: 'target';
    bucketSortOrder?: NodeTypeSortRule[];
    bucketNodeTypeOrder?: string[];
    binSortOrder?: NodeTypeSortRule[];
    binNodeTypeOrder?: string[];
  }>();

  const nodes = useStageSelector(getNetworkNodesForType);
  const edges = useStageSelector(getNetworkEdges);
  const codebook = useSelector(getCodebook);
  const { leavePrompt, shownPromptIndices } = useCensusPromptNavigation(
    prompts,
    nodes,
  );
  const directed = isDirectedEdgeType(codebook, createEdge);
  // On a directed prompt the focal node is the source of the edges it asks
  // about, unless the prompt makes it the target.
  const focalIsTarget = directed && focalRole === 'target';
  // Screen-reader-only English, naming the end of each edge the listed people
  // would be.
  const listName = focalIsTarget ? 'Source nodes' : 'Target nodes';
  const listNameId = useId();
  // A directed prompt asks each direction on its own turn, so a node that has
  // been focal is still listed for the others.
  const removeAfterConsideration = removeSetting && !directed;

  // The nodes the rules allow the focal node to connect to, in the prompt's
  // direction.
  const partnersOf = useCallback(
    (focal: NcNode, candidates: readonly NcNode[]) =>
      candidates.filter(
        (node) =>
          node[entityPrimaryKeyProperty] !== focal[entityPrimaryKeyProperty] &&
          (focalIsTarget
            ? edgeTypeAllowsEndpoints(
                codebook,
                createEdge,
                node.type,
                focal.type,
              )
            : edgeTypeAllowsEndpoints(
                codebook,
                createEdge,
                focal.type,
                node.type,
              )),
      ),
    [codebook, createEdge, focalIsTarget],
  );

  // The focal people are stepped through by position, so each prompt keeps the
  // order it began with even when the list re-sorts, such as once the
  // passphrase is entered. Undefined while that order is still settling.
  const bucketOrder = useNodeTypeStepOrder(
    nodes,
    bucketSortOrder,
    bucketNodeTypeOrder,
    subjectTypes,
    promptIndex,
  );

  // Each node takes a turn as focal unless it has nobody to be asked about:
  // none the rules allow, or, with removeAfterConsideration, only people who
  // were focal before it and so have been considered with it already.
  const focalPeople = useMemo(
    () =>
      bucketOrder?.filter(
        (focal, index) =>
          partnersOf(
            focal,
            removeAfterConsideration
              ? nodes.filter(
                  (node) => !bucketOrder.slice(0, index).includes(node),
                )
              : nodes,
          ).length > 0,
      ),
    [bucketOrder, nodes, partnersOf, removeAfterConsideration],
  );

  // The index of the last step.
  const lastStep = (focalPeople ?? []).length - 1;

  // `opensOnLast` marks a prompt entered backwards before its order settled:
  // it has no last step yet, so the stage moves there once the order is known.
  const [step, setStep] = useState({
    prompt: promptIndex,
    index: 0,
    opensOnLast: false,
  });
  // Seeded in the render that changes the prompt, so that no render shows the
  // new prompt's people at the step reached on the previous one. The crossing
  // it records is used up, and the new prompt's people animate in.
  if (step.prompt !== promptIndex) {
    const backwards = crossingDirection === 'backwards';
    setStep({
      prompt: promptIndex,
      index: backwards ? Math.max(lastStep, 0) : 0,
      opensOnLast: backwards && focalPeople === undefined,
    });
    setCrossingDirection('forwards');
    setIsTransitioning(true);
  } else if (step.opensOnLast && focalPeople !== undefined) {
    setStep({
      prompt: promptIndex,
      index: Math.max(lastStep, 0),
      opensOnLast: false,
    });
  }
  const currentStep = step.index;

  const source = focalPeople?.[currentStep];

  const track = useTrack();
  useEffect(() => {
    if (source) {
      track('focal_node', { node_id: source[entityPrimaryKeyProperty] });
    }
  }, [source, track]);

  const targets = useMemo(
    () => (source ? partnersOf(source, nodes) : []),
    [nodes, source, partnersOf],
  );
  const sortedTargets = useNodeTypeSortedList(
    targets,
    binSortOrder,
    binNodeTypeOrder,
    subjectTypes,
  );

  /**
   * Hijack stage navigation:
   * - If we are moving forward and not on the last step, increment the step
   * - If we are moving forward and on the last step, allow navigation
   * - If we are moving backward, decrement the step until we reach 0
   * - If we are moving backward and on step 0, allow navigation
   */
  useBeforeNext((direction, intent) => {
    if (intent === 'jump') {
      setCrossingDirection(direction);
      return true;
    }

    // Nobody is shown until the order settles, so there is no step to leave.
    if (!focalPeople) return false;

    if (direction === 'forwards') {
      if (currentStep < lastStep) {
        setStep((prev) => ({ ...prev, index: prev.index + 1 }));
        setIsTransitioning(true);
        return 'MOVED_WITHIN_STAGE';
      }

      setCrossingDirection('forwards');
      return leavePrompt('forwards');
    }

    if (direction === 'backwards') {
      if (currentStep > 0) {
        setStep((prev) => ({ ...prev, index: prev.index - 1 }));
        setIsTransitioning(true);
        return 'MOVED_WITHIN_STAGE';
      }

      setCrossingDirection('backwards');
      return leavePrompt('backwards');
    }

    return true;
  });

  // Fallback: restore overflow after animation duration in case
  // onLayoutAnimationComplete doesn't fire (e.g. no layout change).
  useEffect(() => {
    if (!isTransitioning) return undefined;
    const timer = setTimeout(() => setIsTransitioning(false), 800);
    return () => clearTimeout(timer);
  }, [isTransitioning]);

  // The edge between the focal node and a listed one, in the prompt's
  // direction.
  const edgeBetween = useCallback(
    (focal: NcNode, listed: NcNode) => {
      const [from, to] = focalIsTarget ? [listed, focal] : [focal, listed];
      return {
        from: from[entityPrimaryKeyProperty],
        to: to[entityPrimaryKeyProperty],
        type: createEdge,
      };
    },
    [createEdge, focalIsTarget],
  );

  const handleNodeClick = useCallback(
    (focal: NcNode, listed: NcNode) => () => {
      void dispatch(
        toggleEdge({ ...edgeBetween(focal, listed), currentStep: stageStep }),
      );
    },
    [dispatch, edgeBetween, stageStep],
  );

  const filteredTargets = useMemo(() => {
    if (!removeAfterConsideration || !bucketOrder || !source) {
      return sortedTargets;
    }
    const considered = new Set(
      bucketOrder
        .slice(0, bucketOrder.indexOf(source))
        .map((node) => node[entityPrimaryKeyProperty]),
    );
    return sortedTargets.filter(
      (node) => !considered.has(node[entityPrimaryKeyProperty]),
    );
  }, [sortedTargets, bucketOrder, removeAfterConsideration, source]);

  const renderItem = useCallback(
    (node: NcNode, itemProps: ItemProps) => {
      if (!source) return null;
      // The edge a click toggles, in the prompt's direction.
      const selected =
        findEdge(edges, edgeBetween(source, node), directed) !== undefined;
      return (
        <ConnectedMotionNode
          {...itemProps}
          nodeId={node[entityPrimaryKeyProperty]}
          type={node.type}
          size="sm"
          selected={selected}
          onClick={handleNodeClick(source, node)}
          layoutId={node[entityPrimaryKeyProperty]}
        />
      );
    },
    [edges, source, edgeBetween, directed, handleNodeClick],
  );

  // The prompt asks about the focal node, so it can name it. It keeps naming
  // the outgoing node until it has left.
  const focalLabel = useNodeLabel(source);
  const focalOnScreen = useValuesUntilExit(source?.[entityPrimaryKeyProperty], {
    attributes: { focal: source?.[entityAttributesProperty] },
    labels: { focal: focalLabel },
    ids: { focal: source?.[entityPrimaryKeyProperty] },
  });

  return (
    <div className="interface">
      {/* Like a census with no pairs, the prompt waits for a focal node to
          ask about, as the node itself does. */}
      {focalOnScreen.values.labels.focal !== undefined && (
        <DynamicValueEntity {...focalOnScreen.values}>
          <Prompts shownPromptIndices={shownPromptIndices} />
        </DynamicValueEntity>
      )}
      <AnimatePresence
        mode="popLayout"
        onExitComplete={focalOnScreen.onExitComplete}
      >
        {source ? (
          <ConnectedMotionNode
            nodeId={source[entityPrimaryKeyProperty]}
            type={source.type}
            size="md"
            className="z-10"
            layoutId={source[entityPrimaryKeyProperty]}
            key={source[entityPrimaryKeyProperty]}
            onLayoutAnimationComplete={() => setIsTransitioning(false)}
          />
        ) : focalPeople ? (
          <div key="missing" className="h-24" />
        ) : null}
      </AnimatePresence>
      <Panel panelNumber={0} noCollapse className="w-full max-w-7xl">
        {/* Named from an element of its own, so that only the name, and not
            the people listed, is marked English. */}
        <span id={listNameId} className="sr-only" lang="en">
          {listName}
        </span>
        <NodeList
          id="dyad-census-targets"
          items={filteredTargets}
          renderItem={renderItem}
          selectionMode="none"
          layoutGroupId={null}
          animationKey={promptIndex}
          aria-labelledby={listNameId}
          announcedName={listName}
        />
      </Panel>
    </div>
  );
}

export default OneToManyDyadCensus;
