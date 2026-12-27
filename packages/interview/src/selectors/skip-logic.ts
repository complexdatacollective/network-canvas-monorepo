import { createSelector } from '@reduxjs/toolkit';

import {
  createInterviewReads,
  filteredNetwork,
  type InterviewReads,
  type InterviewValues,
  isStageSkipped,
  resolveSkipLogicDestinationIndex,
  type RuleReads,
} from '@codaco/network-query';
import type {
  Filter,
  Functions,
  SkipLogic,
  SkipLogicDestination,
  StageSubject,
  ValuesCodebook,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type NcEdge,
  type NcNetwork,
  type NcNode,
} from '@codaco/shared-consts';

import { getStages } from '../store/modules/protocol';
import type { RootState } from '../store/store';
import { getCensusSteps, getOneToManyTurns } from './dyad-census';
import { getRouteReads } from './interviewReads';
import { getStageIndex } from './session';

export { interviewDate } from '../utils/interviewDate';

type RoutableStage = {
  id: string;
  type?: string;
  skipLogic?: SkipLogic;
  subject?: StageSubject;
  filter?: Filter;
  behaviours?: object;
  presets?: readonly { layout?: string; filter?: Filter }[];
  prompts?: readonly object[];
  /** The uses of functions that the stage's rules name. */
  functions?: Functions;
};

type CensusCodebook = Parameters<typeof getCensusSteps>[0];

/** The parts of a protocol that decide which stages are on the route. */
export type RoutableProtocol = {
  stages: readonly RoutableStage[];
  codebook: CensusCodebook & ValuesCodebook;
};

const CENSUS_STAGE_TYPES = new Set([
  'DyadCensus',
  'TieStrengthCensus',
  'OneToManyDyadCensus',
]);

export type AvailableStage = {
  kind: 'available';
};

export type LocallySkippedStage = {
  kind: 'local-skip';
  destination?: SkipLogicDestination;
};

export type BypassedStage = {
  kind: 'bypassed';
  by: {
    stageId: string;
    stageIndex: number;
    destination: SkipLogicDestination;
  };
};

/**
 * A stage that works only with the people or relationships it shows, when the
 * network has none for it to show, so the participant has nothing to do there.
 */
export type EmptyStage = {
  kind: 'empty';
};

export type StageAvailability =
  | AvailableStage
  | LocallySkippedStage
  | BypassedStage
  | EmptyStage;

export type UnavailableStage = LocallySkippedStage | BypassedStage | EmptyStage;

export type NavigableStages = {
  currentAvailability: StageAvailability | undefined;
  isCurrentStepValid: boolean;
  nextValidStageIndex: number;
  previousValidStageIndex: number;
};

const AVAILABLE: AvailableStage = { kind: 'available' };
const EMPTY: EmptyStage = { kind: 'empty' };

// How many of a stage's subject the network must hold for these stages to
// give the participant something to do: a form, bin, map or canvas needs one
// person or relationship. Stages that add people (the name generators and the
// Network Composer) and stages that show no subject are never empty. A census
// has no subject, and is judged by its prompts (`censusHasAStep`).
const SUBJECTS_NEEDED: Partial<Record<string, number>> = {
  AlterForm: 1,
  AlterEdgeForm: 1,
  CategoricalBin: 1,
  OrdinalBin: 1,
  Geospatial: 1,
  Sociogram: 1,
  Narrative: 1,
};

/**
 * How many of its subject type a Narrative draws, counted as far as
 * `needed`. Each preset draws the people its own filter leaves who are placed
 * in its layout, so the stage shows someone when any preset does.
 */
const narrativeSubjectsShown = (
  stage: RoutableStage,
  reads: RuleReads,
  subjectTypes: readonly string[],
  needed: number,
): number => {
  const { network } = reads.interview;
  let most = 0;
  for (const { layout, filter } of stage.presets ?? []) {
    if (layout === undefined) continue;
    const visible = filteredNetwork(network, filter, reads);
    let count = 0;
    for (const node of visible.nodes) {
      if (
        subjectTypes.includes(node.type) &&
        Boolean(node[entityAttributesProperty][layout])
      ) {
        count += 1;
      }
      if (count >= needed) return count;
    }
    most = Math.max(most, count);
  }
  return most;
};

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item: unknown): item is string => typeof item === 'string')
    : [];

// The focal node types, listed node types, focal role and removal setting of
// a One-to-Many census prompt, read from a prompt of any shape. A prompt that
// names no focal or listed types has nobody to ask about.
const oneToManySettings = (
  prompt: object,
): {
  focalTypes: string[];
  listedTypes: string[];
  focalRole?: 'target';
  removeAfterConsideration?: boolean;
} => ({
  focalTypes: 'focalTypes' in prompt ? stringsOf(prompt.focalTypes) : [],
  listedTypes: 'listedTypes' in prompt ? stringsOf(prompt.listedTypes) : [],
  ...('focalRole' in prompt &&
    prompt.focalRole === 'target' && { focalRole: 'target' as const }),
  ...('removeAfterConsideration' in prompt &&
    prompt.removeAfterConsideration === true && {
      removeAfterConsideration: true,
    }),
});

// Whether any prompt of a census can ask about a pair of `nodes`, each prompt
// among the nodes of its own node types: its edge type's endpoint rules may
// allow no pair of the types the network holds. A One-to-Many prompt needs a
// node of one of its focal types with somebody of its listed types to be
// asked about.
const censusHasAStep = (
  stage: RoutableStage,
  codebook: CensusCodebook,
  nodes: readonly NcNode[],
): boolean =>
  (stage.prompts ?? []).some((prompt) => {
    if (!('createEdge' in prompt) || typeof prompt.createEdge !== 'string') {
      return false;
    }
    const { createEdge } = prompt;
    return stage.type === 'OneToManyDyadCensus'
      ? getOneToManyTurns(
          codebook,
          { createEdge, ...oneToManySettings(prompt) },
          nodes,
        ).length > 0
      : getCensusSteps(
          codebook,
          {
            createEdge,
            nodeTypes: 'nodeTypes' in prompt ? stringsOf(prompt.nodeTypes) : [],
          },
          nodes,
        ).length > 0;
  });

/**
 * Whether a stage that works with its subjects has none to work with,
 * counting the subjects its interface shows: those of the stage's subject
 * types in the network its filter leaves. A census has nothing to ask when no
 * prompt's edge type allows a pair of the nodes of the prompt's own node
 * types in that network. A Narrative has a filter for each preset instead,
 * and draws only the people placed in a preset's layout; one that lets the
 * participant draw still has something to do on an empty canvas.
 */
const hasNothingToAsk = (
  stage: RoutableStage,
  codebook: CensusCodebook,
  reads: RuleReads,
): boolean => {
  const { network } = reads.interview;
  if (stage.type && CENSUS_STAGE_TYPES.has(stage.type)) {
    const visible = filteredNetwork(network, stage.filter, reads);
    return !censusHasAStep(stage, codebook, visible.nodes);
  }
  const needed = stage.type ? SUBJECTS_NEEDED[stage.type] : undefined;
  const subject = stage.subject;
  if (needed === undefined || !subject || subject.entity === 'ego') {
    return false;
  }
  const subjectTypes =
    subject.entity === 'node' ? subject.types : [subject.type];
  if (stage.type === 'Narrative') {
    if (
      stage.behaviours &&
      'freeDraw' in stage.behaviours &&
      stage.behaviours.freeDraw === true
    ) {
      return false;
    }
    return narrativeSubjectsShown(stage, reads, subjectTypes, needed) < needed;
  }

  const visible = filteredNetwork(network, stage.filter, reads);
  const entities: readonly (NcNode | NcEdge)[] =
    subject.entity === 'edge' ? visible.edges : visible.nodes;
  let count = 0;
  for (const entity of entities) {
    if (subjectTypes.includes(entity.type)) count += 1;
    if (count >= needed) return false;
  }
  return true;
};

/**
 * Build the active interview route in protocol order.
 *
 * A hidden, reachable stage may bypass the stages before its configured
 * destination. Rules on those bypassed stages are deliberately not evaluated;
 * the destination itself remains reachable and is evaluated normally, which
 * allows destinations to chain when they are also hidden.
 *
 * A reachable stage that gives the participant nothing to do is off the route too, so
 * navigation passes it in either direction, and a participant who comes back
 * from the stage after it is not sent forward again.
 */
const stageAvailability = (
  { stages, codebook }: RoutableProtocol,
  interview: InterviewReads,
): Record<number, StageAvailability> => {
  const availability = Object.fromEntries(
    stages.map((_, index) => [index, AVAILABLE]),
  ) as Record<number, StageAvailability>;
  for (let stageIndex = 0; stageIndex < stages.length; stageIndex += 1) {
    if (availability[stageIndex]?.kind === 'bypassed') {
      continue;
    }

    const stage = stages[stageIndex];
    if (!stage) continue;
    const reads: RuleReads = { interview, functions: stage.functions };
    if (!stage.skipLogic || !isStageSkipped(stage.skipLogic, reads)) {
      if (hasNothingToAsk(stage, codebook, reads))
        availability[stageIndex] = EMPTY;
      continue;
    }

    const { destination } = stage.skipLogic;
    availability[stageIndex] = {
      kind: 'local-skip',
      ...(destination ? { destination } : {}),
    };

    if (!destination) {
      continue;
    }

    const destinationIndex = resolveSkipLogicDestinationIndex(
      destination,
      stages,
      stageIndex,
    );

    // Protocol validation guarantees a real forward target. Keep the runtime
    // defensive for preview/host payloads that may not have been validated.
    if (destinationIndex === undefined) {
      continue;
    }

    for (
      let bypassedIndex = stageIndex + 1;
      bypassedIndex < destinationIndex;
      bypassedIndex += 1
    ) {
      availability[bypassedIndex] = {
        kind: 'bypassed',
        by: {
          stageId: stage.id,
          stageIndex,
          destination,
        },
      };
    }
  }

  return availability;
};

/**
 * Which stages the interview would show for a saved network, by stage index:
 * the route that skip logic, and stages with nothing to ask, leave. `today` is
 * the date that the interview reads as today's (`interviewDate`), and
 * `interviewValues` is its ID, the protocol's name and its language, which the
 * host gives because none of them is in the network.
 */
export const buildStageAvailabilityMap = (
  protocol: RoutableProtocol,
  network: NcNetwork,
  today: string,
  interviewValues: InterviewValues,
): Record<number, StageAvailability> =>
  stageAvailability(
    protocol,
    createInterviewReads({
      network,
      codebook: protocol.codebook,
      today,
      interviewValues,
    }),
  );

/**
 * Select the last stage on the active route before the interview ends, for a
 * saved network: the stage a review of a finished interview stops at. Finish
 * stages are not reviewed, because finishing is not something a review can
 * do. Returns undefined when the active route reaches no other stage.
 */
export const getLastAvailableAuthoredStageIndex = (
  protocol: RoutableProtocol,
  network: NcNetwork,
  today: string,
  interviewValues: InterviewValues,
): number | undefined => {
  const { stages } = protocol;
  const availability = buildStageAvailabilityMap(
    protocol,
    network,
    today,
    interviewValues,
  );

  for (let index = stages.length - 1; index >= 0; index -= 1) {
    if (stages[index]?.type === 'FinishSession') continue;
    if (availability[index]?.kind === 'available') return index;
  }

  return undefined;
};

/**
 * The route as it is now. A participant is about to reach a stage when they
 * navigate, so what navigates dispatches `dateRead` before it reads this.
 */
export const getStageAvailabilityMap: (
  state: RootState,
) => Record<number, StageAvailability> = createSelector(
  getStages,
  getRouteReads,
  (stages, reads) =>
    stageAvailability({ stages, codebook: reads.codebook ?? {} }, reads),
);

/**
 * Compatibility view for consumers that only need to know whether a stage is
 * on the active route. Both a stage's own skip rule and an earlier stage's
 * targeted jump make it unavailable to automatic navigation.
 */
export const getSkipMap: (state: RootState) => Record<number, boolean> =
  createSelector(getStageAvailabilityMap, (availabilityMap) =>
    Object.fromEntries(
      Object.entries(availabilityMap).map(([index, availability]) => [
        index,
        availability.kind !== 'available',
      ]),
    ),
  );

// Selector that uses the live route to determine the nearest next and previous
// available stages for the supplied current step.
export const getNavigableStages: (
  state: RootState,
  currentStep: number,
) => NavigableStages = createSelector(
  getStageAvailabilityMap,
  getSkipMap,
  getStageIndex,
  (availabilityMap, skipMap, currentStep) => {
    const currentAvailability = availabilityMap[currentStep];
    const isCurrentStepValid = skipMap[currentStep] === false;
    const stageIndexes = Object.keys(skipMap).map(Number);

    const nextStage = stageIndexes.find(
      (stageIndex) => stageIndex > currentStep && skipMap[stageIndex] === false,
    );
    const previousStage = stageIndexes
      .toReversed()
      .find(
        (stageIndex) =>
          stageIndex < currentStep && skipMap[stageIndex] === false,
      );

    return {
      currentAvailability,
      isCurrentStepValid,
      nextValidStageIndex: nextStage ?? currentStep,
      previousValidStageIndex: previousStage ?? currentStep,
    };
  },
);

/**
 * Where a participant who arrives at `step` other than by the interview's own
 * navigation belongs: at `step` when it is on the route, or when there is
 * nowhere else to go.
 *
 * A stage that a targeted route passes, or that has nothing to ask about, is
 * passed forwards: to the next stage on the route, which is the configured
 * destination or the next available stage after it. A stage that skips itself
 * without a destination is passed backwards, to the nearest earlier stage on
 * the route, or forwards when there is none.
 */
export const resolveArrivalStep = ({
  step,
  navigation: {
    currentAvailability,
    isCurrentStepValid,
    nextValidStageIndex,
    previousValidStageIndex,
  },
  end,
}: {
  step: number;
  /** The route around `step`. */
  navigation: NavigableStages;
  /** The first step that may not be entered (a review's finish stage). */
  end?: number;
}): number => {
  if (isCurrentStepValid) return step;
  const passedForwards =
    currentAvailability?.kind === 'bypassed' ||
    currentAvailability?.kind === 'empty' ||
    (currentAvailability?.kind === 'local-skip' &&
      currentAvailability.destination !== undefined);
  const destination =
    passedForwards || previousValidStageIndex === step
      ? nextValidStageIndex
      : previousValidStageIndex;
  return end !== undefined && destination >= end ? step : destination;
};
