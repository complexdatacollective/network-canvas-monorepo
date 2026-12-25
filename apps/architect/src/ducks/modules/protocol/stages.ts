import { createSlice, current, type PayloadAction } from '@reduxjs/toolkit';

import {
  getFamilyPedigreeDependentStages,
  isLastAnonymisationStage,
  isLastFinishStage,
  isStageReferencedAsSkipDestination,
  stagesBlockingMove,
} from '@codaco/protocol-builder-core/stages/stageGuards';
import { creationIndex, type Stage } from '@codaco/protocol-validation';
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
        clearEncryptedVariables: isLastAnonymisationStage(allStages, stageId),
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

      const reorderedStages = [...current(state)];
      const [reorderedStage] = reorderedStages.splice(oldIndex, 1);
      if (!reorderedStage) {
        return;
      }
      reorderedStages.splice(newIndex, 0, reorderedStage);

      if (stagesBlockingMove(current(state), reorderedStages).length > 0) {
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
            prune({ ...initialStage, ...stage }, { keepEmptyArrays: true }),
          );
          return;
        }

        const existing = state.findIndex(({ id }) => id === stageId);
        const held = state[existing];
        if (held === undefined) return;

        state[existing] = prune(
          { ...stage, id: held.id },
          { keepEmptyArrays: true },
        );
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
