import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import {
  findTimelineStructureProblems,
  isFinishSessionStage,
  type SkipLogicDestination,
  type Stage,
} from '@codaco/protocol-validation';
import { createAppAsyncThunk } from '~/ducks/createAppAsyncThunk';
import { getProtocol, getStage } from '~/selectors/protocol';
import prune from '~/utils/prune';

import { commitStage } from './commitStage';
import { deleteStage } from './deleteStage';
import {
  setEdgeTypeDirection,
  setEdgeTypeDirectionInStages,
} from './setEdgeTypeDirection';

type StagesState = Stage[];

type MoveStagePayload = {
  oldIndex: number;
  newIndex: number;
};

// Initial state
const initialState: StagesState = [];

// The base every newly created stage is built on. Kept as a spread base rather
// than a fallback so a created stage's key order stays `label, id, type, …`,
// which the committed interface snapshots record.
const initialStage = {
  label: '',
};

type StageDependencyCandidate = Pick<Stage, 'id' | 'type'> & {
  sourceStageId?: string;
  skipLogic?: {
    destination?: SkipLogicDestination;
  };
};

/**
 * Whether deleting this stage would leave the interview with no finish stage
 * to end at. A protocol's only finish stage cannot be deleted; one with
 * several may lose any of them but the last that remains.
 */
export const isLastFinishStage = (
  stages: readonly Pick<Stage, 'id' | 'type'>[],
  stageId: string,
) => {
  const finishStageIds = stages.flatMap((stage) =>
    stage.type === 'FinishSession' ? [stage.id] : [],
  );
  return finishStageIds.length === 1 && finishStageIds[0] === stageId;
};

/**
 * Where a stage being created is inserted. Finish stages sit together at the
 * end of the interview, so a stage that is not one never goes after the first
 * finish stage, where no participant could reach it: a position at or past
 * that stage puts it just before. A finish stage goes where it was asked for
 * among the others, and otherwise at the end.
 */
export const creationIndex = (
  stages: readonly Pick<Stage, 'type'>[],
  stage: Pick<Stage, 'type'>,
  index: number | undefined,
) => {
  const requested = index ?? stages.length;
  const firstFinish = stages.findIndex(isFinishSessionStage);
  if (isFinishSessionStage(stage)) {
    return firstFinish !== -1 && requested >= firstFinish
      ? Math.min(requested, stages.length)
      : stages.length;
  }
  return firstFinish === -1 ? requested : Math.min(requested, firstFinish);
};

export const getFamilyPedigreeDependentStages = <
  T extends StageDependencyCandidate,
>(
  stages: T[],
  stageId: string,
) =>
  stages.filter(
    (candidate): candidate is T & { sourceStageId: string } =>
      candidate.type === 'NarrativePedigree' &&
      candidate.sourceStageId === stageId,
  );

export const getFamilyPedigreeNodeTypeChangeBlock = <
  T extends StageDependencyCandidate,
>(
  stages: T[],
  stageId: string,
) => getFamilyPedigreeDependentStages(stages, stageId);

export const getSkipDestinationDependentStages = <
  T extends StageDependencyCandidate,
>(
  stages: T[],
  stageId: string,
) =>
  stages.filter(
    (candidate) =>
      candidate.skipLogic?.destination?.type === 'stage' &&
      candidate.skipLogic.destination.stageId === stageId,
  );

const isStageReferencedAsSkipDestination = (
  stages: StageDependencyCandidate[],
  stageId: string,
) => getSkipDestinationDependentStages(stages, stageId).length > 0;

export const getInvalidSkipDestinationReferences = <
  T extends StageDependencyCandidate,
>(
  stages: T[],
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

// Async thunks
const deleteStageAsync = createAppAsyncThunk(
  'stages/deleteStageAsync',
  async (stageId: string, { dispatch, getState }) => {
    const state = getState();
    const stage = getStage(state, stageId);
    const allStages = getProtocol(state)?.stages ?? [];

    if (isStageReferencedAsSkipDestination(allStages, stageId)) {
      return stageId;
    }

    if (isLastFinishStage(allStages, stageId)) {
      return stageId;
    }

    // A NarrativePedigree renders a FamilyPedigree's finalised network via
    // sourceStageId; deleting that source leaves the dependent stage invalid.
    if (stage?.type === 'FamilyPedigree') {
      const dependents = getFamilyPedigreeDependentStages(allStages, stageId);

      if (dependents.length > 0) {
        return stageId;
      }
    }

    dispatch(
      deleteStage({
        stageId,
        clearEncryptedVariables: stage?.type === 'Anonymisation',
      }),
    );
    return stageId;
  },
);

// Stages slice
const stagesSlice = createSlice({
  name: 'stages',
  initialState,
  reducers: {
    moveStage: (state, action: PayloadAction<MoveStagePayload>) => {
      const { oldIndex, newIndex } = action.payload;

      if (
        oldIndex < 0 ||
        oldIndex >= state.length ||
        newIndex < 0 ||
        newIndex >= state.length
      ) {
        return;
      }

      const reorderedStages = state.map((stage) => ({
        id: stage.id,
        label: stage.label,
        type: stage.type,
        skipLogic: stage.skipLogic
          ? { destination: stage.skipLogic.destination }
          : undefined,
      }));
      const [reorderedStage] = reorderedStages.splice(oldIndex, 1);
      if (!reorderedStage) {
        return;
      }
      reorderedStages.splice(newIndex, 0, reorderedStage);

      if (getInvalidSkipDestinationReferences(reorderedStages).length > 0) {
        return;
      }

      // The interview ends at its finish stages, which sit together at the
      // end: they may change places among themselves, but a move that would
      // leave another stage after the first of them, or the interview ending
      // anywhere else, is refused.
      if (
        findTimelineStructureProblems(reorderedStages).length >
        findTimelineStructureProblems(state).length
      ) {
        return;
      }

      const movedStage = state[oldIndex];
      if (!movedStage) {
        return;
      }
      state.splice(oldIndex, 1);
      state.splice(newIndex, 0, movedStage);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(deleteStage, (state, action) => {
        const { stageId } = action.payload;

        if (isStageReferencedAsSkipDestination(state, stageId)) {
          return undefined;
        }

        if (isLastFinishStage(state, stageId)) {
          return undefined;
        }

        return state.filter((stage) => stage.id !== stageId);
      })
      .addCase(setEdgeTypeDirection, (state, action) => {
        setEdgeTypeDirectionInStages(state, action.payload);
      })
      // The ONLY way a stage is created or edited. It always saves the whole
      // stage (overwrite, not merge), because a key the form no longer carries
      // has been removed rather than left untouched.
      .addCase(commitStage, (state, action) => {
        const { stageId, stage, index } = action.payload;

        if (!stageId) {
          state.splice(
            creationIndex(state, stage, index),
            0,
            prune({ ...initialStage, ...stage }),
          );
          return;
        }

        const existing = state.findIndex(({ id }) => id === stageId);
        const current = state[existing];
        if (current === undefined) return;

        state[existing] = prune({ ...stage, id: current.id });
      });
  },
});

// Export action creators (thunks)
//
// Writing a stage is NOT here: `commitStage` is the only way a stage is created
// or edited (see the extra reducer above). The merge-in-place `updateStage` and
// `deletePrompt` reducers this slice used to carry were left with no callers by
// that change and have been deleted, so there is no second way back in.
export const actionCreators = {
  deleteStage: deleteStageAsync,
  moveStage: (oldIndex: number, newIndex: number) =>
    stagesSlice.actions.moveStage({ oldIndex, newIndex }),
};

// Export for backwards compatibility and testing
export const test = {
  deleteStage: (stageId: string) =>
    deleteStage({ stageId, clearEncryptedVariables: false }),
  moveStage: (oldIndex: number, newIndex: number) =>
    stagesSlice.actions.moveStage({ oldIndex, newIndex }),
};

// Note: StagesState is only used internally

// Export the reducer as default
export default stagesSlice.reducer;
