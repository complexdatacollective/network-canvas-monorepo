'use client';

import { AnimatePresence } from 'motion/react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSelector } from 'react-redux';

import type { ItemProps, Key } from '@codaco/fresco-ui/collection/types';
import Surface from '@codaco/fresco-ui/layout/Surface';
import type { NodeTypeSortRule } from '@codaco/protocol-validation';
import { isDirectedEdgeType } from '@codaco/protocol-validation/edge-type-rules';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';
import { findEdge } from '@codaco/shared-consts/edge-identity';

import { useTrack } from '../../analytics/useTrack';
import { ConnectedMotionNode } from '../../components/ConnectedNode';
import {
  JoinedHeader,
  JoinedPerson,
  useJoinGrip,
} from '../../components/Joined/JoinedHeader';
import {
  changeStyle,
  useJoinedMotionMode,
} from '../../components/Joined/motion';
import { useJoinedFrame } from '../../components/Joined/useJoinedFrame';
import NodeList from '../../components/NodeList';
import Prompts from '../../components/Prompts';
import { usePrompts } from '../../components/Prompts/usePrompts';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import { DynamicValueEntity } from '../../dynamicValues/DynamicValueScope';
import { useValuesUntilExit } from '../../dynamicValues/useValuesUntilExit';
import useBeforeNext from '../../hooks/useBeforeNext';
import useCensusPromptNavigation from '../../hooks/useCensusPromptNavigation';
import useMediaQuery from '../../hooks/useMediaQuery';
import useNodeTypeSortedList, {
  useNodeTypeStepOrder,
} from '../../hooks/useNodeTypeSortedList';
import { useStageSelector } from '../../hooks/useStageSelector';
import { getOneToManyTurns } from '../../selectors/dyad-census';
import {
  getNetworkEdges,
  getNetworkNodesForType,
} from '../../selectors/session';
import { getCodebook } from '../../store/modules/protocol';
import { addEdge, deleteEdge } from '../../store/modules/session';
import { useAppDispatch } from '../../store/store';
import type { Direction, StageProps } from '../../types';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';

type OneToManyDyadCensusProps = StageProps<'OneToManyDyadCensus'>;

/**
 * The focal person is drawn as an `sm` node, the size of the nodes in the
 * list, and scaled up to the size of an `md` node. With a 16 px root font
 * size, an `sm` node is 96 px across and an `md` node is 112 px across, or
 * 128 px from Tailwind's `tablet-portrait` breakpoint (768 px, set in the
 * Fresco theme). Both sizes are set in rem, so the ratios hold at any root
 * font size. A node's label is fitted to the width at which the node is laid
 * out, and `md` labels use a larger type size and their own fitting steps, so
 * an `md` label can break its lines in different places from an `sm` one.
 * Drawn at `sm`, the label breaks its lines in the same places at the top and
 * in the list, so a person who moves between the two only moves and changes
 * scale.
 */
const TABLET_PORTRAIT = '(min-width: 768px)';
const FOCAL_SCALE = { base: 112 / 96, tabletPortrait: 128 / 96 } as const;

type Swaps = {
  focal: string | undefined;
  /** The person who was focal until the last change. */
  left: string | undefined;
  /** The people listed, and the prompt that the list belongs to. */
  listed: ReadonlySet<string>;
  prompt: number;
  /** The focal person was listed until they became focal. */
  movesIn: boolean;
  /** The person who was focal until now is listed from now on. */
  movesOut: boolean;
};

/**
 * Whether the focal person changes places with their own place in the list.
 * Both are drawn with the person's `layoutId`, so a layout animation moves
 * the person between them: out of the list as they become focal, if they
 * were listed, and back into it as the next person becomes focal, if they
 * are listed again. A person with no place in the list to move from or to
 * arrives or leaves along the join instead. A new prompt brings a new list,
 * so the person leaving then has no place in it to move to.
 *
 * `pending` is true in a render that is about to be replaced, before the
 * step catches up with a new prompt: it changes nothing.
 */
function useSwaps(
  focal: string | undefined,
  listed: ReadonlySet<string>,
  prompt: number,
  pending: boolean,
): Swaps {
  const [known, setKnown] = useState<Swaps>({
    focal,
    left: undefined,
    listed,
    prompt,
    movesIn: false,
    movesOut: false,
  });
  if (pending) return known;
  if (known.focal !== focal) {
    const next = {
      focal,
      left: known.focal,
      listed,
      prompt,
      movesIn: focal !== undefined && known.listed.has(focal),
      movesOut:
        known.focal !== undefined &&
        known.prompt === prompt &&
        listed.has(known.focal),
    };
    setKnown(next);
    return next;
  }
  if (known.listed !== listed || known.prompt !== prompt) {
    setKnown({ ...known, listed, prompt });
  }
  return known;
}

function OneToManyDyadCensus(props: OneToManyDyadCensusProps) {
  const {
    stage: {
      subject: { types: subjectTypes },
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

  // Which way the focal person last changed; null until they have.
  const [changeDirection, setChangeDirection] = useState<Direction | null>(
    null,
  );

  const dispatch = useAppDispatch();

  const { prompt, promptIndex } = usePrompts<{
    createEdge: string;
    focalTypes?: string[];
    focalRole?: 'target';
    removeAfterConsideration?: boolean;
    bucketSortOrder?: NodeTypeSortRule[];
    binSortOrder?: NodeTypeSortRule[];
  }>();
  const { createEdge, bucketSortOrder, binSortOrder } = prompt;

  const nodes = useStageSelector(getNetworkNodesForType);
  const edges = useStageSelector(getNetworkEdges);
  const codebook = useSelector(getCodebook);
  // A prompt is shown only when one of its focal nodes has somebody to be
  // asked about.
  const countFocalNodes = useCallback(
    (
      census: Parameters<typeof getOneToManyTurns>[0],
      censusPrompt: Parameters<typeof getOneToManyTurns>[1],
      censusNodes: readonly NcNode[],
    ) =>
      getOneToManyTurns(census, censusPrompt, subjectTypes, censusNodes).length,
    [subjectTypes],
  );
  const { leavePrompt, shownPromptIndices } = useCensusPromptNavigation(
    prompts,
    nodes,
    countFocalNodes,
  );
  const directed = isDirectedEdgeType(codebook, createEdge);
  const listNameId = useId();

  // The focal people are stepped through by position, so each prompt keeps the
  // order it began with even when the list re-sorts, such as once the
  // passphrase is entered. Undefined while that order is still settling.
  const bucketOrder = useNodeTypeStepOrder(
    nodes,
    bucketSortOrder,
    subjectTypes,
    promptIndex,
  );

  // Each node of the prompt's focal types takes a turn as focal unless it has
  // nobody to be asked about: none the rules allow, or, with
  // removeAfterConsideration, only people who took a turn before it and so
  // have been asked about with it already. The turns follow the bucket order,
  // and each lists its people in the order they were added to the network.
  const turns = useMemo(
    () =>
      bucketOrder &&
      getOneToManyTurns(codebook, prompt, subjectTypes, nodes, bucketOrder),
    [bucketOrder, codebook, nodes, prompt, subjectTypes],
  );

  // The index of the last step.
  const lastStep = (turns ?? []).length - 1;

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
  const seeding = step.prompt !== promptIndex;
  if (seeding) {
    const backwards = crossingDirection === 'backwards';
    setStep({
      prompt: promptIndex,
      index: backwards ? Math.max(lastStep, 0) : 0,
      opensOnLast: backwards && turns === undefined,
    });
    setChangeDirection(crossingDirection);
    setCrossingDirection('forwards');
  } else if (step.opensOnLast && turns !== undefined) {
    setStep({
      prompt: promptIndex,
      index: Math.max(lastStep, 0),
      opensOnLast: false,
    });
  }
  const currentStep = step.index;

  const turn = turns?.[currentStep];
  const source = turn?.focal;
  // On a directed edge type, a focal node at the target end lists the
  // sources of its edges.
  const focalIsTarget = directed && turn?.focalRole === 'target';
  // Screen-reader-only English, naming the end of each edge the listed people
  // would be.
  const listName = focalIsTarget ? 'Source nodes' : 'Target nodes';

  const track = useTrack();
  useEffect(() => {
    if (source) {
      track('focal_node', { node_id: source[entityPrimaryKeyProperty] });
    }
  }, [source, track]);

  const listedNodes = useMemo(() => [...(turn?.listed ?? [])], [turn]);
  const sortedTargets = useNodeTypeSortedList(
    listedNodes,
    binSortOrder,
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
    if (!turns) return false;

    if (direction === 'forwards') {
      if (currentStep < lastStep) {
        setStep((prev) => ({ ...prev, index: prev.index + 1 }));
        setChangeDirection('forwards');
        return 'MOVED_WITHIN_STAGE';
      }

      setCrossingDirection('forwards');
      return leavePrompt('forwards');
    }

    if (direction === 'backwards') {
      if (currentStep > 0) {
        setStep((prev) => ({ ...prev, index: prev.index - 1 }));
        setChangeDirection('backwards');
        return 'MOVED_WITHIN_STAGE';
      }

      setCrossingDirection('backwards');
      return leavePrompt('backwards');
    }

    return true;
  });

  // The edge between the focal node and a listed one, in the direction that
  // the focal node's end gives it.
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

  // The list's selection: the people listed who are connected to the focal
  // person, in the direction of the focal person's turn.
  const connectedTargets = useMemo(
    () =>
      new Set(
        source
          ? sortedTargets
              .filter(
                (node) =>
                  findEdge(edges, edgeBetween(source, node), directed) !==
                  undefined,
              )
              .map((node) => node[entityPrimaryKeyProperty])
          : [],
      ),
    [sortedTargets, edges, source, edgeBetween, directed],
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
      dispatch((dispatchEdge, getState) => {
        const stored = getState().session.network.edges;
        for (const target of sortedTargets) {
          const endpoints = edgeBetween(source, target);
          const existingEdge = findEdge(stored, endpoints, directed);
          const selected = keys.has(target[entityPrimaryKeyProperty]);
          if (selected && !existingEdge) {
            void dispatchEdge(
              addEdge({ ...endpoints, currentStep: stageStep }),
            );
          } else if (!selected && existingEdge) {
            dispatchEdge(deleteEdge(existingEdge[entityPrimaryKeyProperty]));
          }
        }
      });
    },
    [source, sortedTargets, edgeBetween, directed, stageStep, dispatch],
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
  const focalId = source?.[entityPrimaryKeyProperty];
  const focalLabel = useNodeLabel(source);
  const focalOnScreen = useValuesUntilExit(focalId, {
    attributes: { focal: source?.[entityAttributesProperty] },
    labels: { focal: focalLabel },
    ids: { focal: focalId },
  });

  // The focal person is joined to the top edge of the card that contains the
  // list, whatever the shape of the stage, as on the original census: the
  // prompt, then the focal person, then the list (see JoinedHeader). Unlike
  // the per-alter forms, the census never puts them beside the card.
  const stageRef = useRef<HTMLDivElement>(null);
  const pinRef = useRef<HTMLDivElement>(null);
  const { measured, rtl, width, height } = useJoinedFrame(stageRef, pinRef);
  const focalScale = useMediaQuery(TABLET_PORTRAIT)
    ? FOCAL_SCALE.tabletPortrait
    : FOCAL_SCALE.base;
  const { skip, reduced } = useJoinedMotionMode();

  const listed = useMemo(
    () => new Set(sortedTargets.map((node) => node[entityPrimaryKeyProperty])),
    [sortedTargets],
  );
  // With reduced or skipped motion nobody moves between the list and the
  // focal place: they fade, as everyone else does.
  const moves = !skip && !reduced;
  const swaps = useSwaps(focalId, listed, step.prompt, seeding);
  const change = {
    ...changeStyle({
      direction: changeDirection,
      beside: false,
      rtl,
      reduced,
    }),
    movesOut: moves && swaps.movesOut,
  };
  const join = useJoinGrip(focalId, {
    header: 'person',
    skip,
    reduced,
    measured,
    away: change.movesOut,
  });
  // The person who was focal moves into their place in the list, rather than
  // growing into it as a person newly listed does.
  const movingIn = useMemo(
    () =>
      change.movesOut && swaps.left !== undefined
        ? new Set([swaps.left])
        : undefined,
    [change.movesOut, swaps.left],
  );

  return (
    <div className="interface">
      {/* Like a census with no pairs, the prompt waits for a focal node to
          ask about, as the node itself does. */}
      {focalOnScreen.values.labels.focal !== undefined && (
        <DynamicValueEntity {...focalOnScreen.values}>
          <Prompts shownPromptIndices={shownPromptIndices} />
        </DynamicValueEntity>
      )}
      {/* The gap is the one that the join is drawn for (see JoinedHeader). */}
      <div
        ref={stageRef}
        className="flex min-h-0 w-full flex-1 flex-col items-center gap-2"
      >
        <div className="pointer-events-none flex shrink-0 justify-center">
          <JoinedHeader
            ref={pinRef}
            join={join}
            measured={measured}
            width={width}
            height={height}
            rtl={rtl}
            beside={false}
          >
            <AnimatePresence
              custom={change}
              onExitComplete={focalOnScreen.onExitComplete}
            >
              {source && (
                <JoinedPerson
                  key={focalId}
                  change={change}
                  movesIn={moves && swaps.movesIn}
                >
                  {/* The space of an `md` node, around the scaled node. A
                      transform does not change the layout, so without it the
                      card would be placed, and the join drawn, around the
                      unscaled node: JoinedHeader measures the layout. */}
                  <div className="tablet-portrait:size-32 flex size-28 items-center justify-center">
                    <ConnectedMotionNode
                      nodeId={source[entityPrimaryKeyProperty]}
                      type={source.type}
                      size="sm"
                      // The scale is a transform of the element that has the
                      // layout id, so the layout animation that moves the
                      // person between the list and the top includes it.
                      // Motion measures the element's layout without its own
                      // transform, and applies that transform to the box
                      // that it animates the element towards. It measures
                      // the place that the person moves from as it is drawn,
                      // scale included. The person therefore grows or shrinks
                      // between their size in the list and their size at the
                      // top, and nothing jumps when the animation ends.
                      style={{ scale: focalScale }}
                      layoutId={source[entityPrimaryKeyProperty]}
                      // Their place in the list is hidden at once, rather than
                      // fading out as they fade in, so they leave it in full.
                      layoutCrossfade={false}
                    />
                  </div>
                </JoinedPerson>
              )}
            </AnimatePresence>
          </JoinedHeader>
        </div>
        {/* The list scrolls within the card, which takes the rest of the
            stage. Between focal people it stays as it is: only who is
            selected changes. */}
        <Surface
          noContainer
          spacing="none"
          shadow="lg"
          className="flex min-h-0 min-w-0 flex-1 flex-col self-stretch"
        >
          {/* Named from an element of its own, so that only the name, and not
              the people listed, is marked English. */}
          <span id={listNameId} className="sr-only" lang="en">
            {listName}
          </span>
          <NodeList
            id="dyad-census-targets"
            items={sortedTargets}
            renderItem={renderItem}
            selectionMode="multiple"
            selectedKeys={connectedTargets}
            onSelectionChange={handleSelectionChange}
            layoutGroupId={null}
            movingInKeys={movingIn}
            animationKey={promptIndex}
            aria-labelledby={listNameId}
          />
        </Surface>
      </div>
    </div>
  );
}

export default OneToManyDyadCensus;
