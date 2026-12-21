'use client';

import { motion } from 'motion/react';
import {
  type ComponentProps,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useState,
} from 'react';
import { useSelector } from 'react-redux';

import { AppMessage } from '@codaco/app-i18n/react';
import RichSelectGroupField, {
  type RichSelectOption,
} from '@codaco/fresco-ui/form/fields/RichSelectGroup';
import { messages as validationMessages } from '@codaco/fresco-ui/form/validation/functions';
import { useShouldSkipAnimations } from '@codaco/fresco-ui/hooks/useSafeAnimate';
import type {
  LocalizedString,
  VariableOptions,
  VariableOptionValue,
} from '@codaco/protocol-validation';
import { isDirectedEdgeType } from '@codaco/protocol-validation/edge-type-rules';
import {
  type DyadCensusMetadataItem,
  entityAttributesProperty,
  entityPrimaryKeyProperty,
} from '@codaco/shared-consts';
import { findEdge } from '@codaco/shared-consts/edge-identity';

import { useTrack } from '../../analytics/useTrack';
import CensusPairCard from '../../components/Pair';
import Prompts from '../../components/Prompts';
import { usePrompts } from '../../components/Prompts/usePrompts';
import { useCurrentStep } from '../../contexts/CurrentStepContext';
import {
  DynamicValueEntity,
  useCensusPromptValues,
} from '../../dynamicValues/DynamicValueScope';
import { markdownSource } from '../../dynamicValues/resolveDynamicText';
import useBeforeNext from '../../hooks/useBeforeNext';
import useCensusPromptNavigation from '../../hooks/useCensusPromptNavigation';
import { useStageSelector } from '../../hooks/useStageSelector';
import useStageValidation from '../../hooks/useStageValidation';
import { useResolveLocalizedString } from '../../localization/ProtocolLocalizationProvider';
import { countCensusSteps, getCensusSteps } from '../../selectors/dyad-census';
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
  updateEdge,
  updateStageMetadata,
} from '../../store/modules/session';
import { useAppDispatch } from '../../store/store';
import type { Direction, StageProps } from '../../types';
import { useNodeLabel } from '../Anonymisation/useNodeLabel';
import {
  getNodePair,
  getStageMetadataResponse,
  isDyadCensusMetadata,
  matchEntry,
} from '../DyadCensus/helpers';
import { getTieStrengthHasEdge } from './helpers';

const fadeVariants = {
  initial: { opacity: 0, transition: { duration: 0.5 } },
  animate: { opacity: 1, transition: { duration: 0.5 } },
  exit: { opacity: 0, transition: { duration: 0.5 } },
};

type TieStrengthCensusProps = StageProps<'TieStrengthCensus'>;

/**
 * Returns a decline-card value that is provably disjoint from every real
 * option value. A real ordinal option may legitimately be valued `'__none__'`
 * (or any other string), so the decline action cannot rely on a fixed magic
 * string. We seed from `useId` — already unique per component instance — and
 * extend it until it no longer matches any actual option value, so identity of
 * the decline card never aliases a data value.
 */
function getDeclineValue(
  seed: string,
  optionValues: ReadonlySet<string | number>,
): string {
  let candidate = `${seed}-decline`;
  while (optionValues.has(candidate)) {
    candidate = `${candidate}-x`;
  }
  return candidate;
}

/**
 * The answer cards for the pair on screen. Their labels are resolved here,
 * beneath the pair's `DynamicValueEntity`, so a decline label naming either
 * person reads the pair shown rather than nobody.
 */
function TieStrengthChoices({
  options,
  negativeLabel,
  declineValue,
  value,
  onChange,
  labelledBy,
}: {
  options: VariableOptions;
  negativeLabel: LocalizedString;
  declineValue: string;
  value: string | number | undefined;
  onChange: ComponentProps<typeof RichSelectGroupField>['onChange'];
  labelledBy: string;
}) {
  const resolve = useResolveLocalizedString();
  const richSelectOptions: RichSelectOption[] = [
    ...options.flatMap((option) =>
      typeof option.value === 'boolean'
        ? []
        : [{ value: option.value, label: resolve(option.label).text }],
    ),
    { value: declineValue, label: markdownSource(resolve(negativeLabel)) },
  ];
  return (
    <RichSelectGroupField
      orientation="horizontal"
      options={richSelectOptions}
      autoFocus
      value={value}
      onChange={onChange}
      aria-labelledby={labelledBy}
    />
  );
}

export default function TieStrengthCensus(props: TieStrengthCensusProps) {
  const { stage, getNavigationHelpers } = props;
  const { moveForward } = getNavigationHelpers();
  const dispatch = useAppDispatch();
  const { currentStep } = useCurrentStep();
  const shouldSkipAnimations = useShouldSkipAnimations();

  const baseId = useId();
  const pairLabelId = `${baseId}-pair`;
  const promptLabelId = `${baseId}-prompt`;

  const [changeDirection, setChangeDirection] = useState<Direction | null>(
    null,
  );
  const [pairIndex, setPairIndex] = useState(0);

  const { promptIndex, prompt } = usePrompts<(typeof stage.prompts)[number]>();
  const { createEdge, edgeVariable, negativeLabel } = prompt;

  const nodes = useStageSelector(getNetworkNodesForType);
  const edges = useStageSelector(getNetworkEdges);
  const edgeColor = useSelector(getEdgeColorForType(createEdge));
  const stageMetadata = useStageSelector(getStageMetadata);
  const codebook = useSelector(getCodebook);
  const directed = isDirectedEdgeType(codebook, createEdge);
  const pairs = useMemo(
    () => getCensusSteps(codebook, prompt, nodes),
    [codebook, prompt, nodes],
  );
  const hasPairs = pairs.length > 0;
  const { leavePrompt, shownPromptIndices, stepsBefore } =
    useCensusPromptNavigation(stage.prompts, nodes, countCensusSteps);
  const promptValues = useCensusPromptValues(stage, prompt);

  const edgeVariableDefinition = edgeVariable
    ? codebook.edge?.[createEdge]?.variables?.[edgeVariable]
    : undefined;
  const edgeVariableOptions: VariableOptions =
    edgeVariableDefinition?.type === 'ordinal' ||
    edgeVariableDefinition?.type === 'categorical'
      ? edgeVariableDefinition.options
      : [];

  // Collision-free decline sentinel: must never equal a real option value, so a
  // legitimate option valued e.g. '__none__' is treated as data, not decline.
  const declineValue = getDeclineValue(
    baseId,
    new Set(
      edgeVariableOptions.flatMap((option) =>
        typeof option.value === 'boolean' ? [] : [option.value],
      ),
    ),
  );

  const pair =
    pairIndex >= 0 && pairIndex < pairs.length
      ? (pairs[pairIndex] ?? null)
      : null;
  const [fromNode, toNode] = getNodePair(nodes, pair);

  // Keyed on the ids, as a filtered network gives the same pair a new array
  // whenever an answer changes it.
  const track = useTrack();
  const [pairFrom, pairTo] = pair ?? [];
  useEffect(() => {
    if (pairFrom !== undefined && pairTo !== undefined) {
      track('pair_shown', { node_a_id: pairFrom, node_b_id: pairTo });
    }
  }, [pairFrom, pairTo, track]);

  // Compute edge state directly from Redux
  const existingEdgeId =
    (pair &&
      findEdge(
        edges,
        { from: pair[0], to: pair[1], type: createEdge },
        directed,
      )?.[entityPrimaryKeyProperty]) ??
    false;

  const edgeVariableValue: string | number | undefined = (() => {
    if (!edgeVariable || !existingEdgeId) return undefined;
    const edge = edges.find(
      (e) => e[entityPrimaryKeyProperty] === existingEdgeId,
    );
    const value = edge?.[entityAttributesProperty]?.[edgeVariable];
    if (typeof value === 'string' || typeof value === 'number') {
      return value;
    }
    return undefined;
  })();

  const metadataResponse = pair
    ? getStageMetadataResponse(stageMetadata, promptIndex, pair, directed)
    : { exists: false, value: undefined };

  // Scope the answered-state to THIS prompt's edgeVariable. A shared-type edge
  // created by a sibling prompt is not an answer for this prompt unless this
  // prompt's edgeVariable is set on it.
  const hasEdge: boolean | null = getTieStrengthHasEdge({
    edgeExists: !!existingEdgeId,
    edgeVariable,
    edgeVariableValue,
    metadataExists: metadataResponse.exists,
  });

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

  // Validation
  useStageValidation({
    constraints: [
      {
        direction: 'forwards',
        isMet: !hasPairs || hasEdge !== null,
        kind: 'comparison_response_required',
        hint: {
          description: <AppMessage message={validationMessages.required} />,
          variant: 'destructive',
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
      setChangeDirection('forwards');

      if (pairIndex < pairs.length - 1) {
        setPairIndex((i) => i + 1);
        return 'MOVED_WITHIN_STAGE';
      }

      setPairIndex(0);
      return leavePrompt('forwards');
    }

    if (direction === 'backwards') {
      setChangeDirection('backwards');

      if (pairIndex > 0) {
        setPairIndex((i) => i - 1);
        return 'MOVED_WITHIN_STAGE';
      }

      // Back to the previous prompt's last pair.
      return leavePrompt('backwards', (steps) =>
        setPairIndex(Math.max(0, steps - 1)),
      );
    }

    return false;
  });

  // Auto-advance, through the latest moveForward
  const advanceToNext = useEffectEvent(() => moveForward());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (isTouched && hasEdge !== null) {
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
  }, [isTouched, isChanged, hasEdge, shouldSkipAnimations]);

  // Handle option selection
  const handleChange = (value: VariableOptionValue | false) => {
    if (!pair || isTouched) return;

    setIsChanged(hasEdge !== (value !== false));
    setIsTouched(true);

    if (value === false) {
      // Negative option selected - delete edge and record in metadata
      if (existingEdgeId) {
        dispatch(deleteEdge(existingEdgeId));
      }

      const existingMetadata = isDyadCensusMetadata(stageMetadata)
        ? stageMetadata.filter(
            (item) => !matchEntry(promptIndex, pair, directed)(item),
          )
        : [];

      dispatch(
        updateStageMetadata({
          currentStep,
          metadata: [
            ...existingMetadata,
            [promptIndex, ...pair, false],
          ] as DyadCensusMetadataItem[],
        }),
      );
      return;
    }

    // Ordinal option selected - create or update edge with variable value
    if (isDyadCensusMetadata(stageMetadata)) {
      dispatch(
        updateStageMetadata({
          currentStep,
          metadata: stageMetadata.filter(
            (item) => !matchEntry(promptIndex, pair, directed)(item),
          ),
        }),
      );
    }

    if (existingEdgeId) {
      void dispatch(
        updateEdge({
          edgeId: existingEdgeId,
          attributePatch: {
            set: {
              [edgeVariable!]: value,
            },
            unset: [],
          },
        }),
      );
    } else {
      void dispatch(
        addEdge({
          from: pair[0],
          to: pair[1],
          type: createEdge,
          attributeData: {
            [edgeVariable!]: value,
          },
          currentStep,
        }),
      );
    }
  };

  const fromLabel = useNodeLabel(fromNode);
  const toLabel = useNodeLabel(toNode);

  return (
    // The pair on screen is who the prompts can name: the first and second
    // person, as the pair shows them.
    <DynamicValueEntity
      {...promptValues}
      attributes={{
        dyadSource: fromNode?.[entityAttributesProperty],
        dyadTarget: toNode?.[entityAttributesProperty],
      }}
      labels={{ dyadSource: fromLabel, dyadTarget: toLabel }}
      ids={{
        dyadSource: fromNode?.[entityPrimaryKeyProperty],
        dyadTarget: toNode?.[entityPrimaryKeyProperty],
      }}
      types={{ dyadSource: fromNode?.type, dyadTarget: toNode?.type }}
    >
      <div className="interface pt-(--interview-top-row) pb-0">
        {hasPairs && (
          <motion.div
            variants={fadeVariants}
            initial="initial"
            exit="exit"
            animate="animate"
            className="flex min-h-0 w-full flex-1 flex-col items-center"
          >
            <Prompts
              id={promptLabelId}
              shownPromptIndices={shownPromptIndices}
            />
            {/* The answers stay where they are as the pairs change above
                them. */}
            <CensusPairCard
              index={stepsBefore + pairIndex}
              direction={changeDirection}
              fromNode={fromNode}
              toNode={toNode}
              edgeColor={edgeColor}
              hasEdge={hasEdge}
              labelId={pairLabelId}
              edgeDirection={directed ? 'forward' : undefined}
            >
              <TieStrengthChoices
                options={edgeVariableOptions}
                negativeLabel={negativeLabel}
                declineValue={declineValue}
                value={
                  hasEdge === false
                    ? declineValue
                    : hasEdge && edgeVariableValue !== undefined
                      ? edgeVariableValue
                      : undefined
                }
                onChange={(next) => {
                  if (next === declineValue) {
                    handleChange(false);
                  } else if (
                    typeof next === 'string' ||
                    typeof next === 'number'
                  ) {
                    handleChange(next);
                  }
                }}
                labelledBy={`${pairLabelId} ${promptLabelId}`}
              />
            </CensusPairCard>
          </motion.div>
        )}
      </div>
    </DynamicValueEntity>
  );
}
