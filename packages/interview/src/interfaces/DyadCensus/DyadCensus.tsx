'use client';

import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useEffectEvent, useId, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';

import { AppMessage } from '@codaco/app-i18n/react';
import BooleanField from '@codaco/fresco-ui/form/fields/Boolean';
import { messages as validationMessages } from '@codaco/fresco-ui/form/validation/functions';
import { useShouldSkipAnimations } from '@codaco/fresco-ui/hooks/useSafeAnimate';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { isDirectedEdgeType } from '@codaco/protocol-validation';
import {
  type DyadCensusMetadataItem,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';
import { findEdge } from '@codaco/shared-consts/edge-identity';

import { useTrack } from '../../analytics/useTrack';
import Pair from '../../components/Pair';
import Prompts from '../../components/Prompts';
import { usePrompts } from '../../components/Prompts/usePrompts';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import { DynamicValueEntity } from '../../dynamicValues/DynamicValueScope';
import { useValuesUntilExit } from '../../dynamicValues/useValuesUntilExit';
import useBeforeNext from '../../hooks/useBeforeNext';
import { useStageSelector } from '../../hooks/useStageSelector';
import useStageValidation from '../../hooks/useStageValidation';
import { getCensusSteps } from '../../selectors/dyad-census';
import {
  getEdgeColorForType,
  getNetworkEdges,
  getNetworkNodesForType,
  getStageMetadata,
} from '../../selectors/session';
import { getCodebook } from '../../store/modules/protocol';
import {
  addEdge,
  deleteEdge,
  updateStageMetadata,
} from '../../store/modules/session';
import { useAppDispatch } from '../../store/store';
import type { StageProps } from '../../types';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';
import {
  getNodePair,
  getStageMetadataResponse,
  isDyadCensusMetadata,
  matchEntry,
} from './helpers';

const choiceVariants = {
  initial: { opacity: 0, translateY: '120%' },
  animate: {
    opacity: 1,
    translateY: '0%',
    transition: { delay: 0.15, type: 'spring' as const },
  },
  exit: { opacity: 0, translateY: '120%' },
};

type DyadCensusProps = StageProps<'DyadCensus'>;

export default function DyadCensus(props: DyadCensusProps) {
  const { stage, getNavigationHelpers } = props;
  const { moveForward } = getNavigationHelpers();
  const dispatch = useAppDispatch();
  const { currentStep } = useCurrentStep();
  const shouldSkipAnimations = useShouldSkipAnimations();

  const baseId = useId();
  const pairLabelId = `${baseId}-pair`;
  const promptLabelId = `${baseId}-prompt`;

  const [isForwards, setIsForwards] = useState(true);
  const [pairIndex, setPairIndex] = useState(0);

  const {
    promptIndex,
    prompt: { createEdge },
  } = usePrompts<(typeof stage.prompts)[number]>();

  const nodes = useStageSelector(getNetworkNodesForType);
  const edges = useStageSelector(getNetworkEdges);
  const edgeColor = useSelector(getEdgeColorForType(createEdge));
  const codebook = useSelector(getCodebook);
  const stageMetadata = useStageSelector(getStageMetadata);
  const directed = isDirectedEdgeType(codebook, createEdge);
  const pairs = useMemo(
    () => getCensusSteps(codebook, { createEdge }, nodes),
    [codebook, createEdge, nodes],
  );
  const hasPairs = pairs.length > 0;
  // Whether any prompt from this one on has a step to ask.
  const laterPromptsHavePairs = stage.prompts
    .slice(promptIndex)
    .some((prompt) => getCensusSteps(codebook, prompt, nodes).length > 0);

  const pair =
    pairIndex >= 0 && pairIndex < pairs.length
      ? (pairs[pairIndex] ?? null)
      : null;
  const [fromNode, toNode] = getNodePair(nodes, pair);

  // Compute edge state directly from Redux. The edge itself lives on the shared
  // graph (keyed by {from,to,type}), so a sibling prompt sharing this
  // createEdge type may have already created it.
  const existingEdgeId =
    (pair &&
      findEdge(
        edges,
        { from: pair[0], to: pair[1], type: createEdge },
        directed,
      )?.[entityPrimaryKeyProperty]) ??
    false;
  const metadataResponse = pair
    ? getStageMetadataResponse(stageMetadata, promptIndex, pair, directed)
    : { exists: false, value: undefined };

  // What to DISPLAY reflects the shared graph (the single source of truth): if
  // an edge of this type exists for the pair — even one created by a sibling
  // prompt sharing this createEdge — the pair reads as connected and 'Yes' is
  // pre-selected. A recorded negative answer for this prompt renders as 'No'.
  const displayedEdge: boolean | null = existingEdgeId
    ? true
    : metadataResponse.exists
      ? false
      : null;

  // Whether THIS prompt has been answered is scoped per prompt via the metadata
  // tuple, NOT raw edge existence. A sibling prompt's shared edge pre-fills the
  // display above but must NOT auto-skip data collection here: the participant
  // still has to click through, which records the per-prompt answer.
  const isAnswered = metadataResponse.exists;

  // Auto-advance tracking
  const [isTouched, setIsTouched] = useState(false);
  const [isChanged, setIsChanged] = useState(false);

  // Reset touch state when pair or prompt changes. Done during render rather
  // than in an effect: an effect would leave one committed render in which the
  // new pair is on screen while the previous pair's touch state still stands,
  // and the auto-advance effect below reads exactly that pair of values.
  const touchScope = `${pairIndex}:${promptIndex}`;
  const [touchedScope, setTouchedScope] = useState(touchScope);
  if (touchedScope !== touchScope) {
    setTouchedScope(touchScope);
    setIsTouched(false);
    setIsChanged(false);
  }

  const track = useTrack();
  useEffect(() => {
    if (pair) {
      track('pair_shown', { node_a_id: pair[0], node_b_id: pair[1] });
    }
  }, [pair, track]);

  // Validation
  useStageValidation({
    constraints: [
      {
        direction: 'forwards',
        isMet: !hasPairs || isAnswered,
        kind: 'comparison_response_required',
        toast: {
          description: <AppMessage message={validationMessages.required} />,
          variant: 'destructive',
          anchor: 'forward',
        },
      },
    ],
  });

  // Navigation
  useBeforeNext((direction, intent) => {
    if (intent === 'jump') {
      setPairIndex(0);
      return true;
    }

    if (direction === 'forwards') {
      setIsForwards(true);

      // Nothing left to ask about: leave the stage, skipping any further
      // prompts. A prompt with nothing to ask moves on to the next.
      if (!laterPromptsHavePairs) {
        return 'FORCE';
      }
      if (!hasPairs) {
        setPairIndex(0);
        return true;
      }

      const isLastPair = pairIndex === pairs.length - 1;
      if (isLastPair) {
        setPairIndex(0);
        return true;
      }

      setPairIndex((i) => i + 1);
      return 'MOVED_WITHIN_STAGE';
    }

    if (direction === 'backwards') {
      setIsForwards(false);

      if (pairIndex > 0) {
        setPairIndex((i) => i - 1);
        return 'MOVED_WITHIN_STAGE';
      }

      // pairIndex === 0: step back to the previous prompt's last pair, or
      // leave the stage from the first prompt.
      if (promptIndex === 0) {
        return true;
      }

      const previousPrompt = stage.prompts[promptIndex - 1];
      const previousSteps = previousPrompt
        ? getCensusSteps(codebook, previousPrompt, nodes).length
        : 0;
      setPairIndex(Math.max(0, previousSteps - 1));
      return true;
    }

    return false;
  });

  // Auto-advance, through the latest moveForward
  const advanceToNext = useEffectEvent(() => moveForward());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (isTouched && isAnswered) {
      const advance = () => {
        setIsTouched(false);
        setIsChanged(false);
        advanceToNext();
      };

      if (!isChanged || shouldSkipAnimations) {
        advance();
      } else {
        timer = setTimeout(advance, 350);
      }
    }

    return () => {
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [isTouched, isChanged, isAnswered, shouldSkipAnimations]);

  // Edge state management
  const setEdge = (value: boolean | undefined) => {
    if (!pair || value === undefined) return;

    setIsChanged(displayedEdge !== value);
    setIsTouched(true);

    if (value) {
      // Idempotent on the shared graph: only create the edge when one of this
      // type does not already exist for the pair (a re-select / double-tap, or
      // a sibling prompt sharing createEdge, must not append a duplicate).
      if (!existingEdgeId) {
        void dispatch(
          addEdge({
            from: pair[0],
            to: pair[1],
            type: createEdge,
            currentStep,
          }),
        );
      }

      // Record a per-prompt positive answer so this prompt is independently
      // answered, symmetric with the 'No' path below.
      const existingMetadata = isDyadCensusMetadata(stageMetadata)
        ? stageMetadata.filter(
            (item) => !matchEntry(promptIndex, pair, directed)(item),
          )
        : [];

      const entry: DyadCensusMetadataItem = [
        promptIndex,
        pair[0],
        pair[1],
        value,
      ];
      dispatch(
        updateStageMetadata({
          currentStep,
          metadata: [...existingMetadata, entry],
        }),
      );
      return;
    }

    // value === false
    if (existingEdgeId) {
      dispatch(deleteEdge(existingEdgeId));
    }

    const existingMetadata = isDyadCensusMetadata(stageMetadata)
      ? stageMetadata.filter(
          (item) => !matchEntry(promptIndex, pair, directed)(item),
        )
      : [];

    const entry: DyadCensusMetadataItem = [
      promptIndex,
      pair[0],
      pair[1],
      value,
    ];
    dispatch(
      updateStageMetadata({
        currentStep,
        metadata: [...existingMetadata, entry],
      }),
    );
  };

  // The pair the prompts name stays the outgoing one until it has left.
  const fromLabel = useNodeLabel(fromNode);
  const toLabel = useNodeLabel(toNode);
  const pairOnScreen = useValuesUntilExit(`${promptIndex}_${pairIndex}`, {
    attributes: {
      dyadSource: fromNode?.[entityAttributesProperty],
      dyadTarget: toNode?.[entityAttributesProperty],
    },
    labels: { dyadSource: fromLabel, dyadTarget: toLabel },
    ids: {
      dyadSource: fromNode?.[entityPrimaryKeyProperty],
      dyadTarget: toNode?.[entityPrimaryKeyProperty],
    },
  });

  return (
    // The pair on screen is who the prompts can name: the first and second
    // person, as the pair shows them.
    <DynamicValueEntity {...pairOnScreen.values}>
      <div className="interface">
        {hasPairs && (
          <motion.div
            variants={{
              initial: { opacity: 0 },
              animate: { opacity: 1 },
              exit: { opacity: 0 },
            }}
            initial="initial"
            exit="exit"
            animate="animate"
            className="flex w-full flex-1 flex-col items-center"
          >
            <motion.div className="flex w-full grow flex-col items-center justify-center">
              <AnimatePresence
                mode="wait"
                custom={isForwards}
                initial={false}
                onExitComplete={pairOnScreen.onExitComplete}
              >
                <Pair
                  key={`${promptIndex}_${pairIndex}`}
                  fromNode={fromNode}
                  toNode={toNode}
                  edgeColor={edgeColor}
                  hasEdge={displayedEdge}
                  animateForwards={isForwards}
                  labelId={pairLabelId}
                  direction={directed ? 'forward' : undefined}
                />
              </AnimatePresence>
            </motion.div>
            <MotionSurface
              noContainer
              className="flex size-fit shrink-0 grow-0 flex-col items-center justify-center gap-4"
              variants={choiceVariants}
              initial="initial"
              animate="animate"
            >
              <Prompts id={promptLabelId} />
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${promptIndex}_${pairIndex}_choice`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <BooleanField
                    value={displayedEdge ?? undefined}
                    onChange={setEdge}
                    noReset
                    aria-labelledby={`${pairLabelId} ${promptLabelId}`}
                  />
                </motion.div>
              </AnimatePresence>
            </MotionSurface>
          </motion.div>
        )}
      </div>
    </DynamicValueEntity>
  );
}
