import { createSelector } from '@reduxjs/toolkit';
import { find, findIndex } from 'es-toolkit/compat';

import { withDisplayNames } from '@codaco/protocol-builder-core/derived/assets';
import { protocolAsShown } from '@codaco/protocol-builder-core/derived/translationRows';
import {
  completeStudyContext,
  parseProtocolReviewSettings,
  type StudyDetailsDraft,
} from '@codaco/protocol-builder-core/review/settings';
import { type Asset } from '@codaco/protocol-validation';
import type { StudyContext } from '@codaco/shared-consts';
import { canRedo, canUndo } from '~/ducks/middleware/timeline';
import type { RootState } from '~/ducks/modules/root';

/**
 * The protocol as it stands: what the researcher sees, and what is validated,
 * persisted and exported. There is one, and this is it.
 */
export const getProtocol = (state: RootState) => {
  // The activeProtocol in RootState is wrapped by the timeline middleware
  // We need to extract the present value. Optional-chained because unit-test
  // stores register only the slices under test, and a selector reached from a
  // mounted component there must resolve to "no protocol" rather than throw.
  return state.activeProtocol?.present ?? null;
};

/** The protocol with the wording a participant is shown (see `protocolAsShown`). */
export const getProtocolAsShown = (state: RootState) => {
  const protocol = getProtocol(state);
  return protocol ? protocolAsShown(protocol) : protocol;
};

// Protocol metadata selectors
export const getProtocolName = (state: RootState): string | undefined => {
  return getProtocol(state)?.name;
};

/** Whether the protocol has turned the automated protocol review on. */
export const getIsProtocolReviewEnabled = (state: RootState): boolean =>
  getProtocol(state)?.experiments?.protocolReview !== undefined;

// What the protocol stores under `protocolReview` has no shape the schema
// guarantees, so it is read through the app's own tolerant parser.
const getProtocolReviewSettings = createSelector(
  [(state: RootState) => getProtocol(state)?.experiments?.protocolReview],
  (stored) => parseProtocolReviewSettings(stored),
);

/**
 * The study details saved for the protocol review, when they are complete
 * enough for the review service; otherwise undefined.
 */
export const getProtocolReviewStudyContext = createSelector(
  [getProtocolReviewSettings],
  ({ studyDetails }): StudyContext | undefined =>
    completeStudyContext(studyDetails),
);

/** The saved study details as far as they fit, for prefilling the wizard. */
export const getProtocolReviewStudyDetailsDraft = createSelector(
  [getProtocolReviewSettings],
  ({ studyDetails }): StudyDetailsDraft => studyDetails,
);

/**
 * A stable identity for "this protocol has no resources", so the selectors
 * derived from the manifest don't recompute — and hand their consumers a fresh
 * object — on every dispatch while no protocol is loaded.
 */
const EMPTY_ASSET_MANIFEST: Record<string, Asset> = {};

/**
 * The asset manifest exactly as it is stored, validated, exported, and read by
 * Interviewer and Fresco.
 *
 * Use this wherever the researcher's own filename is the subject: the name
 * written into a stage label, the path an asset resolves through. Everything
 * that merely SHOWS a resource wants `getDisplayAssetManifest`, whose names are
 * unique within the protocol.
 */
export const getAssetManifest = (state: RootState) => {
  const protocol = getProtocol(state);
  return protocol?.assetManifest ?? EMPTY_ASSET_MANIFEST;
};

/**
 * The asset manifest as a display surface shows it, with names that are unique
 * within the protocol. Never persisted (see `withDisplayNames`).
 */
export const getDisplayAssetManifest = createSelector(
  [getAssetManifest],
  withDisplayNames,
);

export const getCodebook = (state: RootState) => {
  const protocol = getProtocol(state);
  return protocol?.codebook || null;
};

export const getStageList = createSelector([getProtocol], (protocol) => {
  const stages = protocol ? protocol.stages : [];

  return stages.map((stage) => ({
    id: stage.id,
    type: stage.type,
    label: stage.label,
    // A narrative stage is filtered preset by preset rather than as a whole.
    hasFilter:
      stage.type === 'Narrative'
        ? stage.presets.some((preset) => !!preset.filter)
        : 'filter' in stage
          ? !!stage.filter
          : false,
    hasSkipLogic: !!stage.skipLogic,
    skipLogic: stage.skipLogic
      ? { destination: stage.skipLogic.destination }
      : undefined,
  }));
});

export const getStage = (state: RootState, id: string) => {
  const protocol = getProtocol(state);
  if (!protocol) return null;

  const stage = find(protocol.stages, ['id', id]);
  return stage;
};

export const getStageIndex = (state: RootState, id: string) => {
  const protocol = getProtocol(state);
  if (!protocol) return -1;

  const stageIndex = findIndex(protocol.stages, ['id', id]);
  return stageIndex;
};

// Timeline selector
export const getTimelineLocus = (state: RootState): string | null => {
  // Timeline entries are now Locus objects ({ id, path }); return the id.
  const timeline = state.activeProtocol?.timeline;
  if (timeline && timeline.length > 0) {
    const entry = timeline[timeline.length - 1];
    return entry?.id ?? null;
  }

  return null;
};

// Path recorded on the entry that the next undo would revert (the locus of the
// current present) and the next redo would reapply (the head of futureTimeline).
export const getUndoTargetPath = (state: RootState): string => {
  const timeline = state.activeProtocol?.timeline;
  if (!timeline || timeline.length === 0) return '';
  return timeline[timeline.length - 1]?.path ?? '';
};

export const getRedoTargetPath = (state: RootState): string => {
  const futureTimeline = state.activeProtocol?.futureTimeline;
  if (!futureTimeline || futureTimeline.length === 0) return '';
  return futureTimeline[0]?.path ?? '';
};

// Undo/redo selectors
export const getCanUndo = (state: RootState): boolean => {
  // The reducer's own refusal, asked rather than restated, so the control can
  // never advertise — and `undoWithNavigation` never announce — an operation
  // the reducer would silently drop.
  if (!canUndo(state.activeProtocol)) return false;

  // Strictly stricter than the reducer, deliberately: it would happily make a
  // null past entry the present, and that is not a protocol the editor can
  // show. This term is `getCanUndo`'s alone — it is layered on top of the
  // shared rule, never a restatement of it.
  const past = state.activeProtocol?.past || [];
  const wouldBePresent = past[past.length - 1];
  return wouldBePresent !== null && wouldBePresent !== undefined;
};

export const getCanRedo = (state: RootState): boolean =>
  canRedo(state.activeProtocol);
