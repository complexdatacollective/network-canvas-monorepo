import {
  findTimelineStructureProblems,
  type SkipLogicDestination,
  type Stage,
} from '@codaco/protocol-validation';

type StageDependencyCandidate = Pick<Stage, 'id' | 'type'> & {
  sourceStageId?: string;
  skipLogic?: {
    destination?: SkipLogicDestination;
  };
};

const isLastStageOfType = (
  stages: readonly Readonly<{ id: string; type: string }>[],
  stageId: string,
  type: Stage['type'],
) => {
  const ofType = stages.filter((stage) => stage.type === type);
  return ofType.length === 1 && ofType[0]?.id === stageId;
};

/**
 * Whether deleting this stage would leave the interview with no finish stage
 * to end at. A protocol's only finish stage cannot be deleted; one with
 * several may lose any of them but the last that remains.
 */
export const isLastFinishStage = (
  stages: readonly Readonly<{ id: string; type: string }>[],
  stageId: string,
) => isLastStageOfType(stages, stageId, 'FinishSession');

/**
 * Whether deleting this stage would leave the interview with no Anonymisation
 * stage. Attributes stop being encrypted with that deletion, and not before:
 * any that remains still asks the participant for a passphrase, and its editor
 * still chooses which attributes are encrypted.
 */
export const isLastAnonymisationStage = (
  stages: readonly Readonly<{ id: string; type: string }>[],
  stageId: string,
) => isLastStageOfType(stages, stageId, 'Anonymisation');

export const getFamilyPedigreeDependentStages = <
  T extends StageDependencyCandidate,
>(
  stages: readonly T[],
  stageId: string,
) =>
  stages.filter(
    (candidate): candidate is T & { sourceStageId: string } =>
      candidate.type === 'NarrativePedigree' &&
      candidate.sourceStageId === stageId,
  );

export const getSkipDestinationDependentStages = <
  T extends StageDependencyCandidate,
>(
  stages: readonly T[],
  stageId: string,
) =>
  stages.filter(
    (candidate) =>
      candidate.skipLogic?.destination?.type === 'stage' &&
      candidate.skipLogic.destination.stageId === stageId,
  );

export const isStageReferencedAsSkipDestination = (
  stages: readonly StageDependencyCandidate[],
  stageId: string,
) => getSkipDestinationDependentStages(stages, stageId).length > 0;

export const getInvalidSkipDestinationReferences = <
  T extends StageDependencyCandidate,
>(
  stages: readonly T[],
) =>
  stages.flatMap((sourceStage, sourceIndex) => {
    const destination = sourceStage.skipLogic?.destination;

    if (destination?.type !== 'stage') {
      return [];
    }

    const destinationIndex = stages.findIndex(
      (stage) => stage.id === destination.stageId,
    );

    if (destinationIndex > sourceIndex) {
      return [];
    }

    return [
      {
        sourceStage,
        destinationStage: stages[destinationIndex],
        destinationStageId: destination.stageId,
      },
    ];
  });

/**
 * The stages that stop `stages` being put in the order `reordered`: none when
 * the order is allowed. They are each stage whose skip logic would then lead
 * to an earlier stage or to itself, and, when the new order has more
 * structural problems than the old one, the stages with those problems. The
 * interview ends at its finish stages, which sit together at the end: they may
 * change places among themselves, but no other stage may follow the first.
 */
export const stagesBlockingMove = (
  stages: readonly StageDependencyCandidate[],
  reordered: readonly StageDependencyCandidate[],
): string[] => {
  const skipping = getInvalidSkipDestinationReferences(reordered).map(
    ({ sourceStage }) => sourceStage.id,
  );
  const problems = findTimelineStructureProblems(reordered);
  const misplaced =
    problems.length > findTimelineStructureProblems(stages).length
      ? problems.flatMap((problem) =>
          'stageIndex' in problem
            ? (reordered[problem.stageIndex]?.id ?? [])
            : [],
        )
      : [];
  return [...new Set([...skipping, ...misplaced])];
};
