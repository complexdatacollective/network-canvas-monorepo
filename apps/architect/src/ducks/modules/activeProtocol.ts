import {
  createSlice,
  current,
  type Draft,
  type PayloadAction,
  type UnknownAction,
} from '@reduxjs/toolkit';
import { navigate } from 'wouter/use-browser-location';

import { withoutSuppliedWording } from '@codaco/interview/supplied-wording';
import {
  type CurrentProtocol,
  type LocalizedString,
} from '@codaco/protocol-validation';
import type { StudyContext } from '@codaco/shared-consts';
import type { AppDispatch, RootState } from '~/ducks/store';
import { serializeProtocolReviewSettings } from '~/protocolReview/settings';
import {
  getProtocol,
  getCanRedo,
  getCanUndo,
  getRedoTargetPath,
  getUndoTargetPath,
} from '~/selectors/protocol';
import { resolveTimelineNavTarget } from '~/utils/timelineNavigation';

import { timelineActions } from '../middleware/timeline';
import { getProtocolOwnedHere } from './app';
import assetManifest from './protocol/assetManifest';
import codebook, { writeInterview } from './protocol/codebook';
import { commitStage } from './protocol/commitStage';
import {
  addLocales,
  changeLocale,
  type LocaleOperationResult,
  removeLocale,
  setDefaultLocale,
  setFallbackLocale,
  type OwnerTextDefinitions,
  setTranslation,
  setTranslations,
} from './protocol/localeOperations';
import { withoutVersionsForCodebookChange } from './protocol/removedOptionVersions';
import stages from './protocol/stages';
import { definitionAsStored } from './protocol/utils/helpers';

// Types
type ActiveProtocolState = CurrentProtocol | null;

const initialState = null as ActiveProtocolState;

// A refused operation leaves the protocol untouched, so it records no history.
const applyLocaleOperation = (
  state: Draft<CurrentProtocol> | null,
  operation: (protocol: CurrentProtocol) => LocaleOperationResult,
) => {
  if (!state) return state;
  const result = operation(current(state));
  return result.ok ? result.protocol : undefined;
};

const activeProtocolSlice = createSlice({
  name: 'activeProtocol',
  initialState,
  reducers: {
    setActiveProtocol: (_state, action: PayloadAction<CurrentProtocol>) => {
      // Replace the entire state with the new protocol
      return action.payload;
    },
    updateProtocol: (
      state,
      action: PayloadAction<Partial<CurrentProtocol>>,
    ) => {
      if (!state) return state;
      return {
        ...state,
        ...action.payload,
      };
    },
    updateProtocolDescription: (
      state,
      action: PayloadAction<{ description?: string }>,
    ) => {
      if (!state) return state;
      return { ...state, description: action.payload.description };
    },
    updateProtocolName: (state, action: PayloadAction<{ name: string }>) => {
      if (!state) return state;
      return { ...state, name: action.payload.name };
    },
    updateLastModified: (state, action: PayloadAction<string>) => {
      if (!state) return state;
      return { ...state, lastModified: action.payload };
    },
    addProtocolLocales: (
      state,
      action: PayloadAction<{ locales: readonly string[] }>,
    ) =>
      applyLocaleOperation(state, (protocol) =>
        addLocales(protocol, action.payload.locales),
      ),
    removeProtocolLocale: (state, action: PayloadAction<{ locale: string }>) =>
      applyLocaleOperation(state, (protocol) =>
        removeLocale(protocol, action.payload.locale),
      ),
    setProtocolDefaultLocale: (
      state,
      action: PayloadAction<{ locale: string }>,
    ) =>
      applyLocaleOperation(state, (protocol) =>
        setDefaultLocale(protocol, action.payload.locale),
      ),
    setProtocolFallbackLocale: (
      state,
      action: PayloadAction<{ locale: string }>,
    ) =>
      applyLocaleOperation(state, (protocol) =>
        setFallbackLocale(protocol, action.payload.locale),
      ),
    changeProtocolLocale: (
      state,
      action: PayloadAction<{ from: string; to: string }>,
    ) =>
      applyLocaleOperation(state, (protocol) =>
        changeLocale(protocol, action.payload.from, action.payload.to),
      ),
    setProtocolTranslation: (
      state,
      action: PayloadAction<{
        path: readonly (string | number)[];
        locale: string;
        text: string;
      }>,
    ) =>
      applyLocaleOperation(state, (protocol) =>
        setTranslation(
          protocol,
          action.payload.path,
          action.payload.locale,
          action.payload.text,
        ),
      ),
    // Several texts in one step, so one undo takes back the whole set.
    // The translation table's save: the texts, and the conditions and
    // uses of functions that its text declares (see `setTranslations`).
    setProtocolLocalizedStrings: (
      state,
      action: PayloadAction<{
        updates: readonly Readonly<{
          path: readonly (string | number)[];
          value: LocalizedString;
        }>[];
        definitions?: readonly OwnerTextDefinitions[];
      }>,
    ) =>
      applyLocaleOperation(state, (protocol) =>
        setTranslations(protocol, {
          definitions: action.payload.definitions ?? [],
          updates: action.payload.updates,
        }),
      ),
    // Turning the experiment on keeps every other experiment as it is.
    enableProtocolReview: (state) => {
      if (!state) return state;
      return {
        ...state,
        experiments: {
          ...state.experiments,
          protocolReview: state.experiments?.protocolReview ?? {},
        },
      };
    },
    // Turning it off removes the key, and the study details with it; a
    // protocol left with no experiments stores none.
    disableProtocolReview: (state) => {
      if (!state) return state;
      const { protocolReview: _removed, ...others } = state.experiments ?? {};
      const { experiments: _previous, ...rest } = state;
      return Object.keys(others).length > 0
        ? { ...rest, experiments: others }
        : rest;
    },
    setProtocolReviewStudyContext: (
      state,
      action: PayloadAction<StudyContext>,
    ) => {
      if (!state) return state;
      return {
        ...state,
        experiments: {
          ...state.experiments,
          protocolReview: {
            ...state.experiments?.protocolReview,
            ...serializeProtocolReviewSettings(action.payload),
          },
        },
      };
    },
    clearActiveProtocol: (_state) => {
      // Assets are namespaced per protocol and owned by the library; deleting a
      // protocol (deleteLibraryProtocol) removes its assets. Closing the active
      // protocol must NOT clear the shared asset store.
      return initialState;
    },
  },
  extraReducers: (builder) => {
    builder.addDefaultCase((state, action: UnknownAction) => {
      if (!state) return state;

      // A saved stage's shared words, in the stage's own step.
      if (
        commitStage.match(action) &&
        action.payload.interfaceText !== undefined
      ) {
        state.interfaceText = action.payload.interfaceText;
      }

      // The codebook sections a saved stage's editor changed, in its step.
      if (commitStage.match(action) && action.payload.codebook !== undefined) {
        for (const section of action.payload.codebook) {
          // Stored as a direct codebook write stores it: a type the codebook
          // does not hold yet is created, not just updated.
          if (section.entity === 'ego') {
            state.codebook.ego = definitionAsStored('ego', section.definition);
          } else if (section.entity === 'interview') {
            writeInterview(state.codebook, section.definition);
          } else if (section.entity === 'layout') {
            state.codebook.layouts = {
              ...state.codebook.layouts,
              [section.layoutId]: section.definition,
            };
          } else if (section.entity === 'node') {
            const types = state.codebook.node ?? {};
            state.codebook.node = {
              ...types,
              [section.type]: definitionAsStored(
                'node',
                section.definition,
                section.type in types ? undefined : Object.keys(types).length,
                state.localization.locales,
              ),
            };
          } else {
            const types = state.codebook.edge ?? {};
            state.codebook.edge = {
              ...types,
              [section.type]: definitionAsStored(
                'edge',
                section.definition,
                section.type in types ? undefined : Object.keys(types).length,
              ),
            };
          }
        }
      }

      // Apply sub-reducers to specific parts of the state.
      // Mutate the draft only when the sub-reducer produces a new reference.
      // Immer will automatically produce a new top-level reference from any mutations.
      if (state.stages) {
        const currentStages = current(state.stages);
        const newStages = stages(currentStages, action);
        if (newStages !== currentStages) {
          state.stages = newStages as typeof state.stages;
        }
      }

      const shouldHandleAssetManifest =
        state.assetManifest !== undefined && state.assetManifest !== null
          ? true
          : typeof action.type === 'string' &&
            action.type.startsWith('assetManifest/');
      if (shouldHandleAssetManifest) {
        const currentAssetManifest = state.assetManifest
          ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- current() returns a plain copy of the draft; the sub-reducer's state type differs from it only by Immer's WritableDraft wrapper
            (current(state.assetManifest) as Parameters<
              typeof assetManifest
            >[0])
          : undefined;
        const newAssetManifest = assetManifest(currentAssetManifest, action);
        if (newAssetManifest !== currentAssetManifest) {
          // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the sub-reducer returns the same manifest shape the draft holds, which TypeScript sees only as Immer's WritableDraft wrapper of it
          state.assetManifest = newAssetManifest as typeof state.assetManifest;
        }
      }

      if (state.codebook) {
        const currentCodebook = current(state.codebook);
        const newCodebook = codebook(currentCodebook, action);
        if (newCodebook !== currentCodebook) {
          state.codebook = newCodebook;
        }
      }
      return undefined;
    });
  },
});

// Extract actions and selectors
export const setActiveProtocol = activeProtocolSlice.actions.setActiveProtocol;
export const updateProtocolDescription =
  activeProtocolSlice.actions.updateProtocolDescription;
export const updateProtocolName =
  activeProtocolSlice.actions.updateProtocolName;
export const updateLastModified =
  activeProtocolSlice.actions.updateLastModified;
export const clearActiveProtocol =
  activeProtocolSlice.actions.clearActiveProtocol;
export const {
  addProtocolLocales,
  removeProtocolLocale,
  setProtocolDefaultLocale,
  setProtocolFallbackLocale,
  changeProtocolLocale,
  setProtocolTranslation,
  setProtocolLocalizedStrings,
  enableProtocolReview,
  disableProtocolReview,
  setProtocolReviewStudyContext,
} = activeProtocolSlice.actions;

export const actionCreators = {
  setActiveProtocol: activeProtocolSlice.actions.setActiveProtocol,
  updateProtocol: activeProtocolSlice.actions.updateProtocol,
  updateProtocolDescription:
    activeProtocolSlice.actions.updateProtocolDescription,
  updateProtocolName: activeProtocolSlice.actions.updateProtocolName,
  updateLastModified: activeProtocolSlice.actions.updateLastModified,
  clearActiveProtocol: activeProtocolSlice.actions.clearActiveProtocol,
};

/**
 * The slice's reducer, with the protocol stored as every tool stores one after
 * every change (see `withoutSuppliedWording`): of the wording Network Canvas
 * supplies, it holds only what the researcher changed. So whatever wrote a
 * text (a stage editor, the translation table, an import), a translation that
 * reads exactly as Network Canvas words it is not kept, nor is the
 * researcher's wording for a shared word the protocol no longer shows.
 */
const activeProtocolReducer = (
  state: ActiveProtocolState | undefined,
  action: UnknownAction,
): ActiveProtocolState => {
  const next = activeProtocolSlice.reducer(state, action);
  if (next === null || next === state) return next;
  // A change to the codebook takes out of the text the versions written for
  // options it deleted, however it was written (the codebook, a stage's
  // save, an undo). Opening a protocol is not a change to the one open
  // before it.
  const kept =
    state === undefined || state === null || setActiveProtocol.match(action)
      ? next
      : withoutVersionsForCodebookChange(state, next);
  return withoutSuppliedWording(kept);
};

export default activeProtocolReducer;

const currentPath = () =>
  typeof window !== 'undefined' && window.location
    ? window.location.pathname
    : '';

/**
 * What one activation of the history controls actually did, so the caller can
 * describe it without re-deriving state that has already moved.
 */
export type TimelineOperationOutcome = {
  applied: boolean;
  /** The page the researcher was moved to, or null if they stayed put. */
  navigatedTo: string | null;
};

const NOT_APPLIED: TimelineOperationOutcome = {
  applied: false,
  navigatedTo: null,
};

// User-facing undo/redo. One activation always performs one history operation,
// from whichever page the controls are on (#1389). The route only changes when
// it is needed to reveal the result — `resolveTimelineNavTarget` owns that
// decision — so a change recorded on another page that hosts the controls is
// applied AND brought into view in the same activation, while same-page,
// Summary and legacy (path-less) entries apply in place without moving the
// researcher.
//
// Undo and redo differ only in which end of the history they read, so they are
// two specs over one implementation rather than two copies of it: every guard,
// the confirm-from-state probe and the navigation decision below are shared,
// and a fix to any of them cannot land in one direction and not the other.
type TimelineOperationSpec = {
  /** Whether the history stack has an entry to apply in this direction. */
  canPerform: (state: RootState) => boolean;
  /** The page recorded against the entry about to be applied. */
  getTargetPath: (state: RootState) => string;
  /** The timeline action that applies it. */
  createAction: () => UnknownAction;
};

const performTimelineOperation =
  ({ canPerform, getTargetPath, createAction }: TimelineOperationSpec) =>
  () =>
  (
    dispatch: AppDispatch,
    getState: () => RootState,
  ): TimelineOperationOutcome => {
    const state = getState();
    if (!canPerform(state)) return NOT_APPLIED;
    // A tab that does not own the saved copy cannot persist a history
    // operation: the protocol would visibly rewind and the library write behind
    // it would be dropped (see `protocolValidationListener`). Refuse the whole
    // operation rather than only the move that follows it, so nothing changes
    // on screen and nothing is announced. The controls are not offered there
    // either (`ProjectActions`); this is the enforcement point.
    if (!getProtocolOwnedHere(state)) return NOT_APPLIED;

    // Resolve the destination before dispatching — undo pops the very entry
    // whose recorded page we need.
    const targetPage = resolveTimelineNavTarget(
      getTargetPath(state),
      currentPath(),
    );
    // The CANONICAL protocol, deliberately: the question this probe asks is
    // "did the SAVED protocol change?", and `getProtocol` answers a different
    // one. Since #1382 it is a memoised selector that SYNTHESISES an object
    // while a stage editor's codebook transaction is open, so its answer to
    // `===` is only as good as its cache: reselect 5's `weakMapMemoize` holds
    // every argument it has seen, but a selector reached through a different
    // memoizer — or one whose overlay ever comes to depend on something outside
    // the timeline — would hand back a fresh object for an unchanged protocol,
    // and a refused undo would be reported, and announced, as "Change undone."
    // Reading the raw present has no cache to depend on.
    const previousProtocol = getProtocol(state);

    dispatch(createAction());

    // Confirm from state rather than trusting the pre-flight check, so a
    // reducer that refuses can never be reported (or announced) as applied.
    if (getProtocol(getState()) === previousProtocol) {
      return NOT_APPLIED;
    }

    const navigatedTo = targetPage || null;
    if (navigatedTo) navigate(navigatedTo);

    return { applied: true, navigatedTo };
  };

export const undoWithNavigation = performTimelineOperation({
  canPerform: getCanUndo,
  getTargetPath: getUndoTargetPath,
  createAction: timelineActions.undo,
});

export const redoWithNavigation = performTimelineOperation({
  canPerform: getCanRedo,
  getTargetPath: getRedoTargetPath,
  createAction: timelineActions.redo,
});
