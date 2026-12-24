import {
  getFamilyPedigreeDependentStages,
  getInvalidSkipDestinationReferences,
  getSkipDestinationDependentStages,
  isLastFinishStage,
  stagesBlockingMove,
} from '@codaco/protocol-builder-core/stages/stageGuards';
import type { CurrentProtocol } from '@codaco/protocol-validation';

type Stages = CurrentProtocol['stages'];

/** Why a stage cannot go to a place. */
type PlaceReason =
  | Readonly<{ kind: 'unchanged' }>
  /** `source` would skip to `destination`, which would no longer be after it. */
  | Readonly<{ kind: 'skipOrder'; source: string; destination: string }>
  | Readonly<{ kind: 'finishOrder' }>;

/** A place in the order of the stages: before a stage, or after the last. */
export type MapPlace = Readonly<{
  beforeId: string | null;
  reason: PlaceReason | null;
}>;

const reasonFor = (stages: Stages, reordered: Stages): PlaceReason | null => {
  if (stages.every(({ id }, index) => reordered[index]?.id === id)) {
    return { kind: 'unchanged' };
  }
  if (stagesBlockingMove(stages, reordered).length === 0) return null;
  const [skip] = getInvalidSkipDestinationReferences(reordered);
  return skip === undefined
    ? { kind: 'finishOrder' }
    : {
        kind: 'skipOrder',
        source: skip.sourceStage.id,
        destination: skip.destinationStageId,
      };
};

/** Every place for a stage, with the reason where it cannot go there. */
export const placesFor = (
  { stages }: Pick<CurrentProtocol, 'stages'>,
  stageId: string,
): MapPlace[] => {
  const moved = stages.find(({ id }) => id === stageId);
  if (moved === undefined) return [];
  const others = stages.filter(({ id }) => id !== stageId);
  return [...stages.map(({ id }) => id), null].map((beforeId, position) => {
    const at = stages
      .slice(0, position)
      .filter(({ id }) => id !== stageId).length;
    return {
      beforeId,
      reason: reasonFor(stages, others.toSpliced(at, 0, moved)),
    };
  });
};

/** Why a stage cannot be deleted. */
export type DeletionBlock =
  | Readonly<{ kind: 'lastFinish' }>
  | Readonly<{ kind: 'skipDestination' | 'pedigree'; stageIds: string[] }>;

export const deletionBlock = (
  { stages }: Pick<CurrentProtocol, 'stages'>,
  stageId: string,
): DeletionBlock | null => {
  if (isLastFinishStage(stages, stageId)) return { kind: 'lastFinish' };
  const skipping = getSkipDestinationDependentStages(stages, stageId);
  if (skipping.length > 0) {
    return { kind: 'skipDestination', stageIds: skipping.map(({ id }) => id) };
  }
  const pedigrees = getFamilyPedigreeDependentStages(stages, stageId);
  return pedigrees.length > 0
    ? { kind: 'pedigree', stageIds: pedigrees.map(({ id }) => id) }
    : null;
};
