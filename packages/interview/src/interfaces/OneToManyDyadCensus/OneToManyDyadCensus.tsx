'use client';

import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';

import type { ItemProps, Key } from '@codaco/fresco-ui/collection/types';
import type { SortRule } from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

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
import useSortedNodeList, { useStepOrder } from '../../hooks/useSortedNodeList';
import { useStageSelector } from '../../hooks/useStageSelector';
import {
  getNetworkEdges,
  getNetworkNodesForType,
} from '../../selectors/session';
import { addEdge, deleteEdge, edgeExists } from '../../store/modules/session';
import { useAppDispatch } from '../../store/store';
import type { StageProps } from '../../types';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';

type OneToManyDyadCensusProps = StageProps<'OneToManyDyadCensus'>;

function OneToManyDyadCensus(props: OneToManyDyadCensusProps) {
  const {
    stage: {
      behaviours: { removeAfterConsideration },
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
    prompt: { createEdge, bucketSortOrder, binSortOrder },
    promptIndex,
  } = usePrompts<{
    createEdge: string;
    bucketSortOrder?: SortRule[];
    binSortOrder?: SortRule[];
  }>();

  const nodes = useStageSelector(getNetworkNodesForType);
  const edges = useStageSelector(getNetworkEdges);

  // The focal people are stepped through by position, so each prompt keeps the
  // order it began with even when the list re-sorts, such as once the
  // passphrase is entered. Undefined while that order is still settling.
  const focalPeople = useStepOrder(nodes, bucketSortOrder, promptIndex);

  // The index of the last step. With removeAfterConsideration the last person
  // is never focal: by then they have been considered with everyone else.
  const lastStep =
    (focalPeople ?? nodes).length - (removeAfterConsideration ? 2 : 1);

  const [step, setStep] = useState({ prompt: promptIndex, index: 0 });
  // Seeded in the render that changes the prompt, so that no render shows the
  // new prompt's people at the step reached on the previous one. The crossing
  // it records is used up, and the new prompt's people animate in.
  if (step.prompt !== promptIndex) {
    setStep({
      prompt: promptIndex,
      index: crossingDirection === 'backwards' ? Math.max(lastStep, 0) : 0,
    });
    setCrossingDirection('forwards');
    setIsTransitioning(true);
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
    () =>
      source
        ? nodes.filter(
            (node) =>
              node[entityPrimaryKeyProperty] !==
              source[entityPrimaryKeyProperty],
          )
        : [],
    [nodes, source],
  );
  const sortedTargets = useSortedNodeList(targets, binSortOrder);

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
      return true;
    }

    if (direction === 'backwards') {
      if (currentStep > 0) {
        setStep((prev) => ({ ...prev, index: prev.index - 1 }));
        setIsTransitioning(true);
        return 'MOVED_WITHIN_STAGE';
      }

      setCrossingDirection('backwards');
      return true;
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

  const filteredTargets = useMemo(() => {
    if (!removeAfterConsideration || !focalPeople) return sortedTargets;
    const considered = new Set(
      focalPeople
        .slice(0, currentStep)
        .map((node) => node[entityPrimaryKeyProperty]),
    );
    return sortedTargets.filter(
      (node) => !considered.has(node[entityPrimaryKeyProperty]),
    );
  }, [sortedTargets, focalPeople, removeAfterConsideration, currentStep]);

  // The list's selection: the people listed who are connected to the focal
  // person.
  const connectedTargets = useMemo(
    () =>
      new Set(
        source
          ? filteredTargets
              .filter((node) =>
                edgeExists(
                  edges,
                  node[entityPrimaryKeyProperty],
                  source[entityPrimaryKeyProperty],
                  createEdge,
                ),
              )
              .map((node) => node[entityPrimaryKeyProperty])
          : [],
      ),
    [filteredTargets, edges, source, createEdge],
  );

  // Connects each person listed who is newly selected, and disconnects each
  // one who is no longer selected. Only the people listed are compared: people
  // already considered are not listed, and selecting everyone or clearing the
  // selection must leave their connections alone. The comparison is made with
  // the connections stored when the change arrives, so a person who is already
  // connected is never connected a second time.
  const handleSelectionChange = useCallback(
    (keys: Set<Key>) => {
      if (!source) return;
      const from = source[entityPrimaryKeyProperty];
      dispatch((dispatchEdge, getState) => {
        const stored = getState().session.network.edges;
        for (const target of filteredTargets) {
          const to = target[entityPrimaryKeyProperty];
          const existingEdge = edgeExists(stored, from, to, createEdge);
          if (keys.has(to) && !existingEdge) {
            void dispatchEdge(
              addEdge({ from, to, type: createEdge, currentStep: stageStep }),
            );
          } else if (!keys.has(to) && existingEdge) {
            dispatchEdge(deleteEdge(existingEdge));
          }
        }
      });
    },
    [source, filteredTargets, createEdge, stageStep, dispatch],
  );

  const renderItem = useCallback(
    (node: NcNode, itemProps: ItemProps) => {
      if (!source) return null;
      return (
        <ConnectedMotionNode
          {...itemProps}
          nodeId={node[entityPrimaryKeyProperty]}
          type={node.type}
          size="sm"
          // Read from the stored connections rather than the list, so the ring
          // never waits for the list's selection to catch up with them.
          selected={connectedTargets.has(node[entityPrimaryKeyProperty])}
          layoutId={node[entityPrimaryKeyProperty]}
        />
      );
    },
    [connectedTargets, source],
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
          <Prompts />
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
        <NodeList
          id="dyad-census-targets"
          items={filteredTargets}
          renderItem={renderItem}
          selectionMode="multiple"
          selectedKeys={connectedTargets}
          onSelectionChange={handleSelectionChange}
          layoutGroupId={null}
          animationKey={promptIndex}
          aria-label="Target nodes"
        />
      </Panel>
    </div>
  );
}

export default OneToManyDyadCensus;
