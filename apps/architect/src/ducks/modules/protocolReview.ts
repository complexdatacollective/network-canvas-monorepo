import {
  createSelector,
  createSlice,
  type PayloadAction,
} from '@reduxjs/toolkit';

import {
  type Finding,
  type FindingCategory,
  type FindingSeverity,
  type ProviderAvailability,
  REVIEW_PROVIDERS,
  type ReviewProvider,
  type ReviewQuota,
} from '@codaco/protocol-builder-core/review/contract';
import {
  applyOperations,
  fixFits,
  fixInEffect,
  writtenHolds,
  writtenStands,
} from '@codaco/protocol-builder-core/review/fixEngine';
import {
  OWN_MODEL,
  type OwnModelSettings,
  type ReviewFailure,
  type ReviewWriter,
} from '@codaco/protocol-builder-core/review/ownModel';
import { requestOwnModelReview } from '@codaco/protocol-builder-core/review/ownModelClient';
import {
  editProtocol,
  fixStaysInBounds,
  protocolAsReviewed,
  protocolReplacement,
  recordFix,
} from '@codaco/protocol-builder-core/review/protocolFix';
import type {
  StoredOperation,
  FindingDecision,
  StoredFinding,
  StoredReview,
  StoredReviewRecord,
} from '@codaco/protocol-builder-core/review/record';
import {
  FEEDBACK_COMMENT_MAX_LENGTH,
  type FeedbackOutcome,
  type FeedbackRating,
  type FeedbackReason,
  type FindingFeedback,
} from '@codaco/protocol-builder-core/review/reviewFeedback';
import { currentStageReferences } from '@codaco/protocol-builder-core/review/stageReferences';
import { REVIEW_LIMITS } from '@codaco/protocol-review-worker/contract';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { randomUUID } from '@codaco/shared-consts';
import type { AppDispatch } from '~/ducks/store';
import { getArchitectIntl } from '~/i18n/imperative';
import { openStage } from '~/protocolBuilder/editorDrafts';
import {
  DEFAULT_REVIEW_PROVIDER,
  effectiveQuota,
  getReviewInstallationId,
  readStoredOwnModel,
  readStoredProvider,
  readStoredQuota,
  writeStoredOwnModel,
  writeStoredProvider,
  writeStoredQuota,
} from '~/protocolReview/browserState';
import {
  applyFixEdits,
  describeFixTextEdits,
  type FindingLocation,
  placeholdersReplaceable,
  type FixPlace,
  type FixEdits,
  type FixTextEdit,
  resolveFindingLocation,
  resolveFixPlace,
} from '~/protocolReview/describeFix';
import {
  sendFindingFeedback,
  sendReviewComment,
  captureReviewCompleted,
  captureReviewDecision,
  captureReviewFailed,
  captureReviewStarted,
  completedPayload,
  decisionPayload,
} from '~/protocolReview/reviewAnalytics';
import {
  requestProviderStatus,
  requestReview,
} from '~/protocolReview/reviewClient';
import {
  getReviewClearEpoch,
  readReviewRecord,
  writeReviewRecord,
} from '~/protocolReview/reviewStore';
import {
  getIsProtocolReviewEnabled,
  getProtocol,
  getProtocolReviewStudyContext,
} from '~/selectors/protocol';
import { reportError } from '~/utils/reportError';

import { actionCreators as activeProtocolActions } from './activeProtocol';
import { getActiveProtocolId, getProtocolOwnedHere } from './app';
import type { RootState } from './root';

/**
 * The automated protocol review, for the protocol being edited.
 *
 * Neither persisted by redux-remember (only `app` is) nor part of the undo
 * history (`protocolReview/` actions do not match the timeline's pattern):
 * the review lives in its own IndexedDB record (`reviewStore`), and this
 * slice holds the active protocol's copy, the run in progress and the quota.
 *
 * Everything a finding shows — whether its fix still fits, whether it holds,
 * whether it can be undone — is derived from the protocol as it stands by the
 * selectors at the end, never stored as a flag.
 */

// ---------------------------------------------------------------------------
// State

export type ReviewRun =
  | { status: 'idle' }
  | {
      status: 'running';
      /**
       * Which run this is. Every later word about a run names it, and the
       * slice ignores one that is not about the run it holds: a review that
       * is still finishing for a protocol since closed cannot touch the run
       * of the protocol now open.
       */
      runId: number;
      /** Epoch milliseconds. */
      startedAt: number;
      /** Characters of the model's answer received so far. */
      received: number;
      /** Characters of the summary of the model's thinking received so far. */
      thinking: number;
      /** Who is writing it. */
      provider: ReviewWriter;
    }
  | ({ status: 'failed' } & ReviewFailure);

/**
 * A provider whose budget the service said is spent, and when it starts
 * again, if it said.
 */
type SpentProvider = { retryAt: string | null };

/**
 * Whether applying a finding's edits (`fix`) or its inverse (`undo`) to
 * `protocol` leaves a valid protocol. Kept per finding against the exact
 * protocol object checked: a check for any other protocol is not an answer.
 */
type FixCheck = {
  protocol: CurrentProtocol;
  kind: 'fix' | 'undo';
  valid: boolean;
};

type ProtocolReviewState = {
  /** The record of the active protocol, once read. */
  record: StoredReviewRecord | null;
  run: ReviewRun;
  /** As last reported by the service (see `getProtocolReviewQuota`). */
  quota: ReviewQuota | null;
  /** Who the researcher chose in this browser to write their reviews. */
  provider: ReviewWriter;
  /**
   * The researcher's own model endpoint, as this browser keeps it; null when
   * it keeps none. Reviews are asked of it only while it is also the choice.
   */
  ownModel: OwnModelSettings | null;
  /**
   * The providers the service last said have no budget left. One it has not
   * named, or has not been asked about, is taken to have some (see
   * `reviewProviderChoices`).
   */
  spent: Partial<Record<ReviewProvider, SpentProvider>>;
  checks: Record<string, FixCheck>;
};

const initialState: ProtocolReviewState = {
  record: null,
  run: { status: 'idle' },
  quota: null,
  provider: DEFAULT_REVIEW_PROVIDER,
  ownModel: null,
  spent: {},
  checks: {},
};

const isRun = (
  run: ReviewRun,
  runId: number,
): run is Extract<ReviewRun, { status: 'running' }> =>
  run.status === 'running' && run.runId === runId;

const protocolReviewSlice = createSlice({
  name: 'protocolReview',
  initialState,
  reducers: {
    recordReplaced: (state, action: PayloadAction<StoredReviewRecord>) => {
      if (state.record?.review?.reviewId !== action.payload.review?.reviewId) {
        state.checks = {};
      }
      state.record = action.payload;
    },
    // What is this browser's rather than the protocol's stays.
    reviewCleared: (state) => ({
      ...initialState,
      quota: state.quota,
      provider: state.provider,
      ownModel: state.ownModel,
      spent: state.spent,
    }),
    runStarted: (
      state,
      action: PayloadAction<{
        runId: number;
        startedAt: number;
        provider: ReviewWriter;
      }>,
    ) => {
      state.run = {
        status: 'running',
        runId: action.payload.runId,
        startedAt: action.payload.startedAt,
        received: 0,
        thinking: 0,
        provider: action.payload.provider,
      };
    },
    // The three below are about one run, and do nothing unless it is the run
    // the slice holds.
    runProgress: (
      state,
      action: PayloadAction<{
        runId: number;
        received: number;
        thinking: number;
      }>,
    ) => {
      if (!isRun(state.run, action.payload.runId)) return;
      state.run.received = Math.max(
        state.run.received,
        action.payload.received,
      );
      state.run.thinking = Math.max(
        state.run.thinking,
        action.payload.thinking,
      );
    },
    runFinished: (state, action: PayloadAction<{ runId: number }>) => {
      if (!isRun(state.run, action.payload.runId)) return;
      state.run = { status: 'idle' };
    },
    runFailed: (
      state,
      action: PayloadAction<{ runId: number } & ReviewFailure>,
    ) => {
      const { runId, ...failure } = action.payload;
      if (!isRun(state.run, runId)) return;
      state.run = { status: 'failed', ...failure };
    },
    failureDismissed: (state) => {
      if (state.run.status === 'failed') state.run = { status: 'idle' };
    },
    quotaUpdated: (state, action: PayloadAction<ReviewQuota | null>) => {
      state.quota = action.payload;
    },
    providerChosen: (state, action: PayloadAction<ReviewWriter>) => {
      state.provider = action.payload;
    },
    ownModelSet: (state, action: PayloadAction<OwnModelSettings | null>) => {
      state.ownModel = action.payload;
    },
    providersReported: (
      state,
      action: PayloadAction<ProviderAvailability[]>,
    ) => {
      state.spent = {};
      for (const { provider, available, retryAt } of action.payload) {
        if (!available) state.spent[provider] = { retryAt };
      }
    },
    fixChecked: (
      state,
      action: PayloadAction<{ findingId: string; check: FixCheck }>,
    ) => {
      state.checks[action.payload.findingId] = action.payload.check;
    },
  },
});

const { actions } = protocolReviewSlice;

export default protocolReviewSlice.reducer;

// ---------------------------------------------------------------------------
// Selectors

const selectReview = (state: RootState) => state.protocolReview;

/** The run: idle, running (with progress) or failed (with its code). */
export const getProtocolReviewRun = (state: RootState): ReviewRun =>
  selectReview(state).run;

/**
 * What a running review is doing: the model thinks first, then writes its
 * answer. Writing has begun once any of the answer has arrived.
 */
export type ReviewPhase = 'thinking' | 'writing';

const WRITING_STARTS_AT = 0.45;

/**
 * How far a running review has got, from 0.05 to 0.95. An estimate from the
 * characters received, by design: it only ever increases, and never reaches
 * the end before the answer does. The model's thinking fills the bar up to
 * `WRITING_STARTS_AT` and its answer the rest, so the bar moves from the
 * start with a service that reports the thinking, and waits at the beginning
 * with one that does not.
 */
export const reviewProgressFraction = (
  received: number,
  thinking = 0,
): number =>
  received > 0
    ? Math.min(
        0.95,
        WRITING_STARTS_AT +
          (0.95 - WRITING_STARTS_AT) * (1 - Math.exp(-received / 5000)),
      )
    : 0.05 + (WRITING_STARTS_AT - 0.05) * (1 - Math.exp(-thinking / 2500));

/** The running review's progress, or null when none is running. */
export const getProtocolReviewProgress = (state: RootState): number | null => {
  const { run } = selectReview(state);
  return run.status === 'running'
    ? reviewProgressFraction(run.received, run.thinking)
    : null;
};

/** What the running review is doing, or null when none is running. */
export const getProtocolReviewPhase = (
  state: RootState,
): ReviewPhase | null => {
  const { run } = selectReview(state);
  if (run.status !== 'running') return null;
  return run.received > 0 ? 'writing' : 'thinking';
};

/**
 * The researcher's choice about sharing reviews of this protocol with the
 * team; null while they have not made one.
 */
export const getShareReviewsChoice = (state: RootState): boolean | null =>
  selectReview(state).record?.shareReviews ?? null;

/**
 * Whether the active protocol's record has been read. Until it has, "no
 * review" is not yet an answer.
 */
export const getIsProtocolReviewRecordRead = (state: RootState): boolean =>
  selectReview(state).record !== null;

const selectRecord = (state: RootState) => selectReview(state).record;

/**
 * The stored review of the active protocol: when, in which language, and
 * which language its fixes write (null for a review saved before that was
 * kept).
 */
export const getProtocolReviewSummary = createSelector(
  [selectRecord],
  (record) =>
    record?.review
      ? {
          reviewId: record.review.reviewId,
          createdAt: record.review.createdAt,
          locale: record.review.locale,
          defaultLocale: record.review.defaultLocale ?? null,
        }
      : null,
);

/**
 * What the researcher last wrote about the review as a whole, whether or not
 * it has reached the team yet; empty when nothing.
 */
export const getProtocolReviewComment = (state: RootState): string =>
  selectRecord(state)?.review?.comment ?? '';

/** The written feedback the relay last accepted for the review; empty when none. */
export const getProtocolReviewCommentSent = (state: RootState): string =>
  selectRecord(state)?.review?.feedbackSent?.comment ?? '';

/** The quota at `now`: a quota whose reset has passed reads as full. */
export const getProtocolReviewQuota = (
  state: RootState,
  now: number = Date.now(),
): ReviewQuota | null => effectiveQuota(selectReview(state).quota, now);

/** A provider, and whether a review can be asked of it now. */
export type ReviewProviderChoice = {
  provider: ReviewProvider;
  available: boolean;
  /** Epoch milliseconds its budget starts again, when the service said. */
  retryAt: number | null;
};

const isBudgetCode = (code: ReviewFailure['code']) =>
  code === 'daily_limit' || code === 'monthly_limit';

/**
 * Every provider at `now`, in the service's order. A provider is unavailable
 * while its budget is spent: the service said so when asked, or refused a
 * review for it. Either lasts until the time the service gave; with no time,
 * until the service is asked again or the refusal is dismissed. The refusal
 * counts by itself because the service answers "has room" for the smallest
 * review, and a large protocol can be refused while a small one would run.
 */
export const reviewProviderChoices = (
  { spent, run }: Pick<ProtocolReviewState, 'spent' | 'run'>,
  now: number,
): ReviewProviderChoice[] =>
  REVIEW_PROVIDERS.map((provider) => {
    const marks: (string | null)[] = [];
    const reported = spent[provider];
    if (reported) marks.push(reported.retryAt);
    if (
      run.status === 'failed' &&
      run.provider === provider &&
      isBudgetCode(run.code)
    ) {
      marks.push(run.retryAt);
    }
    const until = marks.map((mark) =>
      mark === null ? null : Date.parse(mark),
    );
    const standing = until.filter((time) => time === null || time > now);
    if (standing.length === 0) {
      return { provider, available: true, retryAt: null };
    }
    const times = standing.filter((time) => time !== null);
    return {
      provider,
      available: false,
      retryAt: times.length === 0 ? null : Math.max(...times),
    };
  });

/**
 * The provider of the service's a review would be asked of: the preferred
 * one, or the first with budget left while that one has none.
 */
export const serviceProviderFor = (
  preferred: ReviewProvider,
  choices: readonly ReviewProviderChoice[],
): ReviewProvider => {
  const available = choices.filter((choice) => choice.available);
  return (
    available.find((choice) => choice.provider === preferred)?.provider ??
    available[0]?.provider ??
    preferred
  );
};

/** Where a review is sent: the service, for a provider, or the researcher's endpoint. */
type ReviewTarget =
  | { provider: ReviewProvider }
  | { provider: typeof OWN_MODEL; settings: OwnModelSettings };

/**
 * Where a review started now would be sent: to the researcher's choice, or
 * to the first provider with budget left while the chosen one has none. The
 * choice itself is kept, and is used again once its budget starts again.
 *
 * The researcher's own model is asked only while it is the choice and this
 * browser keeps its settings (`ownModel`). It is never fallen back to: a
 * review goes to the researcher's endpoint only when they chose that.
 */
export const reviewTargetFor = (
  chosen: ReviewWriter,
  choices: readonly ReviewProviderChoice[],
  ownModel: OwnModelSettings | null,
): ReviewTarget => {
  if (chosen !== OWN_MODEL) {
    return { provider: serviceProviderFor(chosen, choices) };
  }
  return ownModel === null
    ? { provider: serviceProviderFor(DEFAULT_REVIEW_PROVIDER, choices) }
    : { provider: OWN_MODEL, settings: ownModel };
};

/** Where a review started at `now` would be sent. */
export const getProtocolReviewTarget = (
  state: RootState,
  now: number = Date.now(),
): ReviewTarget => {
  const review = selectReview(state);
  return reviewTargetFor(
    review.provider,
    reviewProviderChoices(review, now),
    review.ownModel,
  );
};

export type ReviewStartBlock =
  | { code: 'no_protocol' }
  | { code: 'experiment_off' }
  | { code: 'missing_study_context' }
  | { code: 'running' }
  /** Every provider's budget is spent. */
  | { code: 'budget_spent' }
  | { code: 'hourly_limit'; resetsAt: string };

/**
 * Why a new review cannot start now, or null when it can. Being offline is not
 * covered: the UI follows that itself.
 */
export const getProtocolReviewStartBlock = (
  state: RootState,
  now: number = Date.now(),
): ReviewStartBlock | null => {
  const protocol = getProtocol(state);
  if (!protocol || getActiveProtocolId(state) === null) {
    return { code: 'no_protocol' };
  }
  if (!getIsProtocolReviewEnabled(state)) return { code: 'experiment_off' };
  const review = selectReview(state);
  if (review.run.status === 'running') return { code: 'running' };
  // The budgets and the hourly limit are the service's. A review written by
  // the researcher's own model never reaches the service, so neither applies.
  if (getProtocolReviewTarget(state, now).provider !== OWN_MODEL) {
    const choices = reviewProviderChoices(review, now);
    if (!choices.some((choice) => choice.available)) {
      return { code: 'budget_spent' };
    }
    const quota = getProtocolReviewQuota(state, now);
    if (quota && quota.remaining <= 0) {
      return { code: 'hourly_limit', resetsAt: quota.resetsAt };
    }
  }
  // Last, because it is the one block the researcher lifts themselves, in the
  // dialog every review is asked for through: the blocks above stop that
  // dialog from opening, and this one does not.
  if (!getProtocolReviewStudyContext(state)) {
    return { code: 'missing_study_context' };
  }
  return null;
};

/**
 * `mine` is a problem the researcher chose to fix themselves, and `done` one
 * they have since said they fixed. `fixed` is a fix Architect made.
 */
export type FindingDisplayStatus =
  | 'undecided'
  | 'fixed'
  | 'mine'
  | 'done'
  | 'dismissed';

/**
 * Whether "Fix for me" can be offered:
 * - `available`: the edits fit the protocol as it stands and leave it valid;
 * - `checking`: they fit, and whether the result is valid is being worked out
 *   (`checkFixAvailability`);
 * - `changed`: the researcher has changed a place the fix edits since the
 *   review;
 * - `invalid`: the edits do not apply, or leave the protocol invalid;
 * - `none`: the finding came with no edits.
 */
export type FixAvailability =
  | 'available'
  | 'checking'
  | 'changed'
  | 'invalid'
  | 'none';

export type ReviewFindingView = {
  id: string;
  severity: FindingSeverity;
  category: FindingCategory;
  title: string;
  explanation: string;
  fixSummary: string;
  /** The service's own description of each change, for reading before agreeing. */
  fixChanges: string[];
  /** Each text the fix rewrites, now and after. */
  textEdits: FixTextEdit[];
  decision: FindingDecision;
  /** `fixed` while a fix that was applied stands, or the protocol already is as the fix would leave it. */
  status: FindingDisplayStatus;
  /** Meaningful while the status is not `fixed`. */
  availability: FixAvailability;
  /** Whether Fix for me is offered: undecided or mine, and available. */
  canFix: boolean;
  /** Whether the per-finding Undo is offered (fixed, everything the fix wrote is untouched, and the inverse applies cleanly to a valid protocol). */
  canUndo: boolean;
  /** Whether Undo dismiss is offered: it was dismissed. */
  canRestore: boolean;
  location: FindingLocation;
  /** Where the researcher would make the fix themselves (`resolveFixPlace`). */
  fixPlace: FixPlace;
  /** Whether the researcher rated the problem useful; null until they do. */
  rating: FeedbackRating | null;
  /** Why it was not useful, when they said. */
  ratingReason: FeedbackReason | null;
};

/** Whether an applied fix is still exactly as it was left: what Undo needs. */
const fixHolds = (stored: StoredFinding, protocol: CurrentProtocol) =>
  stored.decision === 'fix' &&
  !!stored.written &&
  writtenHolds(protocolAsReviewed(protocol), stored.written);

const UNRATED: Pick<FindingFeedback, 'rating' | 'reason'> = {
  rating: null,
  reason: null,
};

/** How the researcher rated a problem; both null until they do. */
const ratingOf = (stored: StoredFinding) => stored.rating ?? UNRATED;

/**
 * Whether an applied fix is still made: exactly as it was left, or adjusted
 * since without having been taken back out in between (`noteFixesTakenOut`).
 */
const fixStands = (stored: StoredFinding, protocol: CurrentProtocol) =>
  stored.decision === 'fix' &&
  !!stored.written &&
  (writtenHolds(protocolAsReviewed(protocol), stored.written) ||
    (stored.takenOut !== true &&
      writtenStands(protocolAsReviewed(protocol), stored.written)));

const statusOf = (
  stored: StoredFinding,
  protocol: CurrentProtocol,
): FindingDisplayStatus => {
  // A fix shows as fixed from when it is applied until it is taken back out
  // (the app's own Undo, or the researcher putting back what was there), and
  // whenever the protocol already is as the fix would leave it. Going on to
  // edit what a fix wrote does not take it back out: it stays fixed, and
  // only its own Undo goes (`fixHolds`).
  if (stored.decision === 'dismissed' || stored.decision === 'done') {
    return stored.decision;
  }
  if (fixStands(stored, protocol)) return 'fixed';
  if (
    stored.targets !== null &&
    fixInEffect(
      protocolAsReviewed(protocol),
      stored.operations,
      stored.expected ?? null,
    )
  ) {
    return 'fixed';
  }
  return stored.decision === 'fix' ? 'undecided' : stored.decision;
};

const checkResult = (
  checks: Record<string, FixCheck>,
  findingId: string,
  protocol: CurrentProtocol,
  kind: FixCheck['kind'],
): boolean | null => {
  const check = checks[findingId];
  return check?.protocol === protocol && check.kind === kind
    ? check.valid
    : null;
};

const availabilityOf = (
  stored: StoredFinding,
  protocol: CurrentProtocol,
  checks: Record<string, FixCheck>,
): FixAvailability => {
  if (stored.operations.length === 0) return 'none';
  if (stored.targets === null) return 'invalid';
  if (!fixStaysInBounds(stored.operations)) return 'invalid';
  if (!placeholdersReplaceable(protocol, stored.operations)) return 'invalid';
  if (
    !fixFits(protocolAsReviewed(protocol), stored.operations, stored.targets)
  ) {
    return 'changed';
  }
  const valid = checkResult(checks, stored.finding.id, protocol, 'fix');
  if (valid === null) return 'checking';
  return valid ? 'available' : 'invalid';
};

const undoApplies = (stored: StoredFinding, protocol: CurrentProtocol) =>
  fixHolds(stored, protocol) &&
  stored.inverse !== null &&
  applyOperations(protocolAsReviewed(protocol), stored.inverse).ok;

/**
 * Every finding of the active protocol's review, as the screen shows it, in
 * the service's order (most serious first). Recomputed whenever the protocol
 * changes; validation is the one costly part and is not done here (see
 * `checkFixAvailability`).
 */
export const getProtocolReviewFindings = createSelector(
  [getProtocol, selectRecord, (state: RootState) => selectReview(state).checks],
  (protocol, record, checks): ReviewFindingView[] => {
    if (!protocol || !record?.review) return [];
    const { stageIds } = record.review;
    const current = (text: string) =>
      currentStageReferences(text, stageIds, protocol);
    const reviewed = protocolAsReviewed(protocol);
    return record.review.findings.map((stored) => {
      const { finding } = stored;
      const location = resolveFindingLocation(reviewed, finding);
      const status = statusOf(stored, protocol);
      const availability =
        status === 'fixed' ? 'none' : availabilityOf(stored, protocol, checks);
      return {
        id: finding.id,
        severity: finding.severity,
        category: finding.category,
        title: current(finding.title),
        explanation: current(finding.explanation),
        fixSummary: current(finding.fix.summary),
        fixChanges: finding.fix.changes.map(current),
        textEdits: describeFixTextEdits(
          protocolAsReviewed(protocol),
          stored.operations,
        ),
        decision: stored.decision,
        status,
        availability,
        canFix:
          (status === 'undecided' || status === 'mine') &&
          availability === 'available',
        canUndo:
          status === 'fixed' &&
          undoApplies(stored, protocol) &&
          checkResult(checks, finding.id, protocol, 'undo') === true,
        canRestore: status === 'dismissed',
        location,
        fixPlace: resolveFixPlace(reviewed, stored.operations, location),
        rating: ratingOf(stored).rating,
        ratingReason: ratingOf(stored).reason,
      };
    });
  },
);

export type ReviewFindingCounts = Record<FindingDisplayStatus, number> & {
  total: number;
};

export const getProtocolReviewCounts = createSelector(
  [getProtocolReviewFindings],
  (findings): ReviewFindingCounts => {
    const counts: ReviewFindingCounts = {
      total: findings.length,
      undecided: 0,
      fixed: 0,
      mine: 0,
      done: 0,
      dismissed: 0,
    };
    for (const finding of findings) counts[finding.status] += 1;
    return counts;
  },
);

// ---------------------------------------------------------------------------
// Feedback

/** What became of a problem, as the feedback says it. */
const outcomeOf = (
  stored: StoredFinding,
  protocol: CurrentProtocol,
): FeedbackOutcome => {
  if (fixStands(stored, protocol)) {
    return stored.edited === true ? 'fixed_edited' : 'fixed';
  }
  // Fixed without Architect's fix standing in the protocol: the researcher
  // made the change.
  const status = statusOf(stored, protocol);
  return status === 'fixed' ? 'done' : status;
};

/** How a problem was received, as the protocol and the record now show it. */
const findingFeedback = (
  stored: StoredFinding,
  protocol: CurrentProtocol,
): FindingFeedback => ({
  outcome: outcomeOf(stored, protocol),
  ...ratingOf(stored),
});

/**
 * The feedback of a problem nothing has been done with, which is what counts
 * as sent while nothing has been: there is nothing in it to send.
 */
const UNTOUCHED_FINDING: FindingFeedback = {
  outcome: 'undecided',
  rating: null,
  reason: null,
};

const sameFindingFeedback = (
  a: FindingFeedback,
  b: FindingFeedback = UNTOUCHED_FINDING,
) => a.outcome === b.outcome && a.rating === b.rating && a.reason === b.reason;

// ---------------------------------------------------------------------------
// Thunks

type GetState = () => RootState;
type Thunk<Result> = (dispatch: AppDispatch, getState: GetState) => Result;

/** The review in flight, outside Redux because its controller is not data. */
type InflightRun = {
  controller: AbortController;
  protocolId: string;
  runId: number;
  provider: ReviewWriter;
};

/** The service counts reviews against an hourly limit. */
const QUOTA_WINDOW_MS = 60 * 60 * 1000;

let inflight: InflightRun | null = null;
let lastRunId = 0;

/** Aborts the review in flight and answers which run it was, if any. */
const abortInflight = (): InflightRun | null => {
  const aborted = inflight;
  aborted?.controller.abort();
  inflight = null;
  return aborted;
};

/**
 * Counts a review that was stopped against the displayed quota. The service
 * counts a review it admitted against the hourly limit even when the client
 * goes away, and the client cannot tell whether the request was admitted
 * before it was stopped; so it assumes it was, until the next answer from the
 * service states the quota. An under-count of slots is the safe error.
 *
 * A review the researcher's own model was writing never reached the service,
 * so stopping it counts for nothing.
 */
const countStoppedRun = (dispatch: AppDispatch, stopped: InflightRun) => {
  if (stopped.provider === OWN_MODEL) return;
  const now = Date.now();
  // With nothing saved yet (no review has been answered in this browser),
  // the window is a full one at the service's limit. A window that has run
  // out is replenished on reading. Either way the count goes into a new
  // window, as the service opens one with the review it admits; otherwise
  // the next read would replenish it straight away.
  const quota = effectiveQuota(readStoredQuota(), now) ?? {
    limit: REVIEW_LIMITS.perInstallationPerHour,
    remaining: REVIEW_LIMITS.perInstallationPerHour,
    resetsAt: new Date(now).toISOString(),
  };
  const expired = Date.parse(quota.resetsAt) <= now;
  const counted: ReviewQuota = {
    ...quota,
    remaining: Math.max(0, quota.remaining - 1),
    resetsAt: expired
      ? new Date(now + QUOTA_WINDOW_MS).toISOString()
      : quota.resetsAt,
  };
  writeStoredQuota(counted);
  dispatch(actions.quotaUpdated(counted));
};

/**
 * Brings the slice into line with the active protocol: reads its record when
 * one becomes active, clears the slice when it closes, and aborts a review in
 * flight for a protocol that is no longer the active one. Dispatched by
 * `keepProtocolReviewOnActiveProtocol` whenever the active protocol id changes.
 */
export const syncProtocolReview =
  (): Thunk<Promise<void>> => async (dispatch, getState) => {
    const protocolId = getActiveProtocolId(getState());
    if (inflight && inflight.protocolId !== protocolId) {
      const stopped = abortInflight();
      if (stopped) countStoppedRun(dispatch, stopped);
    }
    // Feedback waiting to go was about the protocol that was open: it goes
    // now, while what was due is known. Anything it fails to send goes when
    // that protocol is next opened (`feedbackSent` says it is due).
    flushScheduledFeedback(dispatch, getState);
    dispatch(actions.reviewCleared());
    dispatch(actions.quotaUpdated(readStoredQuota()));
    dispatch(actions.providerChosen(readStoredProvider()));
    dispatch(actions.ownModelSet(readStoredOwnModel()));
    if (protocolId === null) return;
    const record = await readReviewRecord(protocolId);
    if (getActiveProtocolId(getState()) === protocolId) {
      dispatch(actions.recordReplaced(record));
      // Nothing has checked this protocol's fixes in this session yet.
      void dispatch(checkFixAvailability());
      scheduleFeedback(dispatch, getState);
    }
  };

/**
 * Reads the active protocol's record again, leaving the run alone. For a tab
 * that has just become the protocol's owner: the tab that owned it until now
 * may have saved decisions or a different sharing choice, and the copy this
 * tab holds is from before. A choice of this tab's own that could not be
 * saved still wins (see `readReviewRecord`).
 */
export const refreshProtocolReviewRecord =
  (): Thunk<Promise<void>> => async (dispatch, getState) => {
    const protocolId = getActiveProtocolId(getState());
    if (protocolId === null) return;
    const record = await readReviewRecord(protocolId);
    if (!isStillActive(getState(), protocolId)) return;
    dispatch(actions.recordReplaced(record));
    void dispatch(checkFixAvailability());
    scheduleFeedback(dispatch, getState);
  };

/** Whether `protocolId` is still the protocol open in this tab. */
const isStillActive = (state: RootState, protocolId: string) =>
  getActiveProtocolId(state) === protocolId;

/** The active protocol's record, reading it if the slice does not hold it yet. */
const activeRecord = async (
  dispatch: AppDispatch,
  getState: GetState,
  protocolId: string,
): Promise<StoredReviewRecord> => {
  const held = selectRecord(getState());
  if (held?.protocolId === protocolId) return held;
  const record = await readReviewRecord(protocolId);
  if (getActiveProtocolId(getState()) === protocolId) {
    dispatch(actions.recordReplaced(record));
  }
  return record;
};

/**
 * Saves a protocol's review record, and answers whether it did. Only the tab
 * that owns the protocol's saved copy writes anything about its review, as
 * with the protocol itself: a tab that does not own it may be holding a
 * record the owning tab has since changed, the sharing choice included.
 */
const saveRecord = async (
  dispatch: AppDispatch,
  getState: GetState,
  record: StoredReviewRecord,
  { schedule = false }: { schedule?: boolean } = {},
): Promise<boolean> => {
  if (!getProtocolOwnedHere(getState())) return false;
  if (getActiveProtocolId(getState()) === record.protocolId) {
    dispatch(actions.recordReplaced(record));
  }
  const writing = writeReviewRecord(record);
  // Scheduled before the write is awaited, so a protocol closed meanwhile
  // still flushes the feedback the change made due.
  if (schedule) scheduleFeedback(dispatch, getState);
  await writing;
  return true;
};

export type StartReviewRefusal =
  | 'offline'
  | 'no_protocol'
  | 'experiment_off'
  | 'missing_study_context'
  | 'running'
  | 'budget_spent'
  | 'hourly_limit';

export type StartReviewResult =
  | { status: 'refused'; reason: StartReviewRefusal }
  | { status: 'completed'; findingCount: number }
  | ({ status: 'failed' } & ReviewFailure)
  | { status: 'cancelled' };

/** How a review ended, whoever was asked to write it. */
type RunOutcome =
  | { kind: 'aborted' }
  | { kind: 'error'; failure: ReviewFailure }
  | {
      kind: 'result';
      reviewId: string;
      findings: Finding[];
      /** What the service says is left of the hourly limit; null when it was not asked. */
      quota: ReviewQuota | null;
    };

const HOUR_MS = 60 * 60 * 1000;

/**
 * What stands in for an API key in the protocol as sent. A key is the one
 * resource whose content the protocol itself holds (a file's content is kept
 * apart, and only its name is in the protocol), and it is a credential: it is
 * never sent for review.
 */
export const WITHHELD_API_KEY = '[API key, not sent for review]';

/**
 * The protocol as sent: as reviewed (`protocolAsReviewed`), without
 * `experiments` and with every API key's value withheld. The study details
 * travel in the request's own `studyContext`; fix targets are still recorded
 * against the full protocol.
 */
const protocolForReview = (
  protocol: CurrentProtocol,
): Record<string, unknown> => {
  const { experiments: _experiments, ...rest } = protocol;
  if (!rest.assetManifest) return { ...rest };
  return {
    ...rest,
    assetManifest: Object.fromEntries(
      Object.entries(rest.assetManifest).map(([id, asset]) => [
        id,
        asset.type === 'apikey' ? { ...asset, value: WITHHELD_API_KEY } : asset,
      ]),
    ),
  };
};

const refuse = (reason: StartReviewRefusal): StartReviewResult => ({
  status: 'refused',
  reason,
});

/**
 * Reviews the active protocol. Resolves when the review ends, however it
 * ends; the run is in the slice meanwhile, so it survives the popover closing
 * and the researcher moving between pages. The result is saved against the
 * protocol that was SENT — its targets recorded against that protocol, not
 * the one on screen when the answer arrives.
 *
 * `forProtocolId` is the protocol the researcher asked to have reviewed. A
 * caller that waits for anything between that request and this call (the
 * study details wizard saving) passes it, and a different protocol being
 * active by then starts nothing: a review is never sent for a protocol the
 * researcher did not ask about.
 */
export const startReview =
  (forProtocolId?: string): Thunk<Promise<StartReviewResult>> =>
  async (dispatch, getState) => {
    // The researcher's own model may be on this computer, which needs no
    // connection; whether its endpoint can be reached is found by asking it.
    if (
      typeof navigator !== 'undefined' &&
      !navigator.onLine &&
      getProtocolReviewTarget(getState()).provider !== OWN_MODEL
    ) {
      return refuse('offline');
    }
    const protocolId = getActiveProtocolId(getState());
    if (protocolId === null || !getProtocol(getState())) {
      return refuse('no_protocol');
    }
    if (forProtocolId !== undefined && forProtocolId !== protocolId) {
      return { status: 'cancelled' };
    }
    // Only the owning tab reviews: the result could not be saved from here,
    // and the sharing choice this tab holds may be out of date.
    if (!getProtocolOwnedHere(getState())) return { status: 'cancelled' };
    if (inflight) return refuse('running');
    await activeRecord(dispatch, getState, protocolId);

    // Everything sent comes from one protocol at one moment: this state, and
    // only while the protocol the review was asked for is still the active
    // one. A switch while the record was being read sends nothing.
    const state = getState();
    if (!isStillActive(state, protocolId)) return { status: 'cancelled' };
    if (!getProtocolOwnedHere(state)) return { status: 'cancelled' };
    const record = selectRecord(state);
    if (record?.protocolId !== protocolId) return { status: 'cancelled' };
    const block = getProtocolReviewStartBlock(state);
    if (block !== null) return refuse(block.code);
    const protocol = getProtocol(state);
    const studyContext = getProtocolReviewStudyContext(state);
    // The block above has already refused both; this narrows the types.
    if (!protocol || !studyContext) return refuse('missing_study_context');
    if (inflight) return refuse('running');

    const controller = new AbortController();
    lastRunId += 1;
    const target = getProtocolReviewTarget(state);
    const { provider } = target;
    const run: InflightRun = {
      controller,
      protocolId,
      runId: lastRunId,
      provider,
    };
    const { runId } = run;
    inflight = run;
    const startedAt = Date.now();
    const clearEpoch = getReviewClearEpoch();
    // What is sent, and what every fix is recorded against: the protocol with
    // the wording a participant is shown written out.
    const reviewed = protocolAsReviewed(protocol);
    const locale = getArchitectIntl().locale;
    // Shared only on a choice the researcher made, and only a review the
    // service wrote: one from the researcher's own model never reaches it.
    const share = provider !== OWN_MODEL && record.shareReviews === true;
    dispatch(actions.runStarted({ runId, startedAt, provider }));
    captureReviewStarted({ share, provider });

    const material = {
      locale,
      studyContext,
      protocol: protocolForReview(reviewed),
    };
    const onProgress = (progress: { received: number; thinking: number }) => {
      dispatch(actions.runProgress({ runId, ...progress }));
    };
    let outcome: RunOutcome;
    if (target.provider === OWN_MODEL) {
      const answer = await requestOwnModelReview({
        settings: target.settings,
        request: material,
        signal: controller.signal,
        onProgress,
      });
      outcome =
        answer.kind === 'result'
          ? {
              kind: 'result',
              reviewId: crypto.randomUUID(),
              findings: answer.findings,
              quota: null,
            }
          : answer.kind === 'error'
            ? {
                kind: 'error',
                failure: { provider: OWN_MODEL, code: answer.code },
              }
            : answer;
    } else {
      const answer = await requestReview({
        request: {
          installationId: getReviewInstallationId(),
          provider: target.provider,
          share,
          ...material,
        },
        signal: controller.signal,
        onProgress,
      });
      outcome =
        answer.kind === 'result'
          ? { kind: 'result', ...answer.result }
          : answer.kind === 'error'
            ? {
                kind: 'error',
                failure: {
                  provider: target.provider,
                  code: answer.code,
                  retryAt: answer.retryAt,
                },
              }
            : answer;
    }

    // Cancelled, or the protocol closed or changed: whoever aborted has reset
    // the run, and nothing is saved for a protocol no longer open.
    if (
      inflight !== run ||
      outcome.kind === 'aborted' ||
      !isStillActive(getState(), protocolId) ||
      // Every saved review was cleared (Clear all) while this one ran:
      // saving it would bring a record back into a library being emptied.
      getReviewClearEpoch() !== clearEpoch
    ) {
      if (inflight === run) inflight = null;
      dispatch(actions.runFinished({ runId }));
      return { status: 'cancelled' };
    }
    inflight = null;

    if (outcome.kind === 'error') {
      const { failure } = outcome;
      if (failure.code === 'hourly_limit') {
        const quota: ReviewQuota = {
          limit:
            selectReview(getState()).quota?.limit ??
            REVIEW_LIMITS.perInstallationPerHour,
          remaining: 0,
          resetsAt:
            failure.retryAt ?? new Date(Date.now() + HOUR_MS).toISOString(),
        };
        writeStoredQuota(quota);
        dispatch(actions.quotaUpdated(quota));
      }
      dispatch(actions.runFailed({ runId, ...failure }));
      captureReviewFailed(failure);
      // One provider's budget is spent: ask about the others, so the
      // researcher sees which they can choose instead.
      if (isBudgetCode(failure.code)) void dispatch(refreshReviewProviders());
      return { status: 'failed', ...failure };
    }

    const result = outcome;
    if (result.quota !== null) {
      writeStoredQuota(result.quota);
      dispatch(actions.quotaUpdated(result.quota));
    }
    const findings: StoredFinding[] = result.findings.map(
      (finding: Finding) => ({
        finding,
        ...recordFix(reviewed, finding.fix.operations),
        decision: 'undecided',
        inverse: null,
      }),
    );
    // The share choice may have changed while the review ran. The protocol
    // is still the active one (checked above, with no await since), so the
    // slice holds its record.
    const latest = selectRecord(getState());
    const saved = await saveRecord(dispatch, getState, {
      protocolId,
      shareReviews:
        latest?.protocolId === protocolId
          ? latest.shareReviews
          : record.shareReviews,
      review: {
        reviewId: result.reviewId,
        createdAt: Date.now(),
        locale,
        defaultLocale: reviewed.localization.defaultLocale,
        provider,
        stageIds: reviewed.stages.map((stage) => stage.id),
        findings,
        shared: share,
        feedbackId: randomUUID(),
      },
    });
    dispatch(actions.runFinished({ runId }));
    // Another tab took the protocol's saved copy while the review ran, so
    // this tab could keep none of it: the run ends as if it had been stopped,
    // and nothing is reported as completed.
    if (!saved) return { status: 'cancelled' };
    void dispatch(checkFixAvailability());
    captureReviewCompleted(
      completedPayload(result.findings, Date.now() - startedAt),
      provider,
    );
    return { status: 'completed', findingCount: findings.length };
  };

/**
 * Chooses who writes this browser's reviews from now on. A review already
 * running is not affected: its provider was named when it was sent.
 */
export const chooseReviewProvider =
  (provider: ReviewWriter): Thunk<void> =>
  (dispatch) => {
    writeStoredProvider(provider);
    dispatch(actions.providerChosen(provider));
  };

/**
 * Keeps the researcher's own model endpoint in this browser, for this review
 * and the ones after it. Nothing else is told: not the protocol, and not the
 * Network Canvas service.
 */
export const saveOwnModelSettings =
  (settings: OwnModelSettings): Thunk<void> =>
  (dispatch) => {
    writeStoredOwnModel(settings);
    dispatch(actions.ownModelSet(settings));
  };

let providerStatus: Promise<void> | null = null;

/**
 * Asks the service which providers have budget left, and keeps its answer.
 * An answer that does not come leaves what is known as it is. Asking again
 * while an answer is awaited waits for that one.
 */
export const refreshReviewProviders =
  (): Thunk<Promise<void>> => async (dispatch) => {
    providerStatus ??= (async () => {
      try {
        const reported = await requestProviderStatus();
        if (reported !== null) dispatch(actions.providersReported(reported));
      } finally {
        providerStatus = null;
      }
    })();
    await providerStatus;
  };

/**
 * Stops the review in flight. Nothing is saved. The service still counts one
 * it was writing against the hourly limit, so the displayed quota does too.
 */
export const cancelReview = (): Thunk<void> => (dispatch) => {
  const aborted = abortInflight();
  if (!aborted) return;
  dispatch(actions.runFinished({ runId: aborted.runId }));
  countStoppedRun(dispatch, aborted);
};

/**
 * Removes the active protocol's review, and answers whether it did. The
 * sharing choice stays, and so does every change a fix made to the protocol:
 * those are the protocol's now, and the app's own Undo takes them back.
 */
export const dismissReview =
  (): Thunk<Promise<boolean>> => async (dispatch, getState) => {
    const active = activeReview(getState());
    if (!active) return false;
    // Feedback not yet sent goes now, as it stands: once the review is
    // removed there is nothing left here to send it from.
    const due = dueFeedback(getState());
    const dismissed = await saveRecord(dispatch, getState, {
      ...active.record,
      review: null,
    });
    if (dismissed) {
      cancelScheduledFeedback();
      // Nothing is left to retry from, so a send that fails is lost.
      if (due) void deliverFeedback(dispatch, getState, due);
    }
    return dismissed;
  };

/** Clears a failed run back to idle. */
export const dismissReviewFailure = (): Thunk<void> => (dispatch, getState) => {
  if (selectReview(getState()).run.status === 'failed') {
    dispatch(actions.failureDismissed());
  }
};

export type DecisionRefusal =
  /** No review is loaded for the active protocol. */
  | 'no_review'
  | 'not_found'
  /** This tab does not own the saved copy, so it may not change the protocol. */
  | 'not_owned'
  /** The fix no longer fits: the researcher changed what it edits. */
  | 'changed'
  /** The edits do not apply, or leave the protocol invalid. */
  | 'invalid'
  /** The fix is applied and holds: Undo it instead. */
  | 'fixed'
  /** Undo was asked of a fix that is not applied. */
  | 'not_fixed';

export type DecisionResult =
  | { ok: true }
  | { ok: false; reason: DecisionRefusal };

const refused = (reason: DecisionRefusal): DecisionResult => ({
  ok: false,
  reason,
});

/** The active protocol's record and the review it holds, or null without one. */
const activeReview = (state: RootState) => {
  const record = selectRecord(state);
  if (!record?.review || record.protocolId !== getActiveProtocolId(state)) {
    return null;
  }
  return { record, review: record.review };
};

const findStored = (getState: GetState, findingId: string) => {
  const active = activeReview(getState());
  if (!active) return null;
  const stored = active.review.findings.find(
    (candidate) => candidate.finding.id === findingId,
  );
  return stored ? { record: active.record, stored } : undefined;
};

/** Whether the active protocol still holds the review these edits were asked of. */
const holdsReview = (
  getState: GetState,
  protocolId: string,
  reviewId: string | undefined,
) => {
  const record = selectRecord(getState());
  return (
    isStillActive(getState(), protocolId) &&
    record?.protocolId === protocolId &&
    record.review?.reviewId === reviewId
  );
};

/** `record` with the finding `findingId` of its review changed by `change`. */
/** A fix as JSON whose spacing does not matter, to compare two by. */
const comparableOperations = (operations: readonly StoredOperation[]) =>
  JSON.stringify(
    operations.map((operation) => ({
      ...operation,
      value:
        operation.value === null
          ? null
          : (JSON.parse(operation.value) as unknown),
    })),
  );

/** Whether two fixes write the same. */
const sameOperations = (
  a: readonly StoredOperation[],
  b: readonly StoredOperation[] | null,
) => b !== null && comparableOperations(a) === comparableOperations(b);

const mapFinding = (
  record: StoredReviewRecord,
  findingId: string,
  change: (stored: StoredFinding) => StoredFinding,
): StoredReviewRecord => ({
  ...record,
  review: record.review
    ? {
        ...record.review,
        findings: record.review.findings.map((stored) =>
          stored.finding.id === findingId ? change(stored) : stored,
        ),
      }
    : null,
});

const withFinding = (
  record: StoredReviewRecord,
  findingId: string,
  update: Pick<StoredFinding, 'decision' | 'inverse' | 'written' | 'edited'>,
): StoredReviewRecord =>
  mapFinding(record, findingId, (stored) => ({
    ...stored,
    ...update,
    takenOut: false,
  }));

/**
 * Applies a protocol edit as ONE change in the undo history, as long as the
 * protocol is still `from` and this tab owns it. Returns the protocol as the
 * store then holds it.
 */
const commitProtocolEdit = (
  dispatch: AppDispatch,
  getState: GetState,
  from: CurrentProtocol,
  to: CurrentProtocol,
): CurrentProtocol | DecisionRefusal => {
  const state = getState();
  if (!getProtocolOwnedHere(state)) return 'not_owned';
  if (getProtocol(state) !== from) return 'changed';
  // Removing the stage an editor has open, or changing its interface (which
  // swaps the editor for another), would take its unsaved draft with it:
  // there is nothing left to carry the draft into, and Undo restores only
  // the saved stage. Such an edit is left to the researcher.
  const held = openStage.openStageId();
  const heldBefore = from.stages.find((stage) => stage.id === held);
  const heldAfter = to.stages.find((stage) => stage.id === held);
  if (
    heldBefore !== undefined &&
    (heldAfter === undefined || heldAfter.type !== heldBefore.type)
  ) {
    return 'invalid';
  }
  dispatch(activeProtocolActions.updateProtocol(protocolReplacement(from, to)));
  const committed = getProtocol(getState()) ?? to;
  // A stage editor that is open holds its stage as a draft and saves the
  // whole of it: the edit goes into that draft too, or the next save from
  // the editor would write the stage back as it was before.
  try {
    openStage.carryIntoOpenStage(
      protocolAsReviewed(from),
      protocolAsReviewed(committed),
    );
  } catch (error) {
    reportError(error, { operation: 'protocolReview.carryIntoOpenStage' });
  }
  return committed;
};

/**
 * Records the researcher's choice for one finding:
 * - `fix` (Fix for me) applies its edits now, as one undoable change;
 * - `mine` (I will fix this) keeps it on the list as theirs to do;
 * - `dismissed` puts it away;
 * - `undecided` restores a finding that was `mine` or `dismissed`.
 *
 * A fix that is applied and holds is taken back with `undoFix`, not here.
 */
export const decideFinding =
  (
    findingId: string,
    decision: FindingDecision,
    edits: FixEdits = {},
  ): Thunk<Promise<DecisionResult>> =>
  async (dispatch, getState) => {
    const found = findStored(getState, findingId);
    if (found === null) return refused('no_review');
    if (found === undefined) return refused('not_found');
    const protocol = getProtocol(getState());
    if (!protocol) return refused('no_review');
    if (statusOf(found.stored, protocol) === 'fixed') return refused('fixed');

    if (decision !== 'fix') {
      const saved = await saveRecord(
        dispatch,
        getState,
        withFinding(found.record, findingId, {
          decision,
          inverse: null,
          written: null,
        }),
        { schedule: true },
      );
      if (!saved) return refused('not_owned');
      captureReviewDecision(decisionPayload(decision, found.stored.finding));
      // A finding back on the list needs its fix checked, whatever is on
      // screen: after a reload nothing has checked it yet.
      void dispatch(checkFixAvailability());
      return { ok: true };
    }

    if (!getProtocolOwnedHere(getState())) return refused('not_owned');
    const { stored } = found;
    if (
      stored.operations.length === 0 ||
      stored.targets === null ||
      !fixStaysInBounds(stored.operations)
    ) {
      return refused('invalid');
    }
    if (
      !fixFits(protocolAsReviewed(protocol), stored.operations, stored.targets)
    ) {
      return refused('changed');
    }
    const operations = applyFixEdits(
      protocolAsReviewed(protocol),
      stored.operations,
      edits,
    );
    if (operations === null) return refused('invalid');
    // Opening a value to edit puts it in `edits` as suggested, so the fix
    // counts as edited only when what it writes differs from the suggestion.
    const edited = !sameOperations(
      operations,
      applyFixEdits(protocolAsReviewed(protocol), stored.operations, {}),
    );
    const edit = await editProtocol(protocol, operations);
    // Another protocol opened, or this review was dismissed or replaced,
    // while the edit was worked out: nothing here is about what is open now,
    // so nothing is dispatched or saved.
    if (
      !holdsReview(
        getState,
        found.record.protocolId,
        found.record.review?.reviewId,
      )
    ) {
      return refused('no_review');
    }
    if (!edit.ok) {
      if (Object.keys(edits).length === 0) {
        dispatch(
          actions.fixChecked({
            findingId,
            check: { protocol, kind: 'fix', valid: false },
          }),
        );
      }
      return refused(edit.reason);
    }
    const committed = commitProtocolEdit(
      dispatch,
      getState,
      protocol,
      edit.protocol,
    );
    if (typeof committed === 'string') return refused(committed);

    // The inverse leads back to the protocol it was applied to, which was
    // valid, so Undo is known to be available without another check.
    dispatch(
      actions.fixChecked({
        findingId,
        check: { protocol: committed, kind: 'undo', valid: true },
      }),
    );
    const latest = findStored(getState, findingId);
    await saveRecord(
      dispatch,
      getState,
      withFinding(latest?.record ?? found.record, findingId, {
        decision: 'fix',
        inverse: edit.inverse,
        written: edit.written,
        edited,
      }),
      { schedule: true },
    );
    captureReviewDecision(decisionPayload('fix', stored.finding));
    return { ok: true };
  };

/**
 * Takes an applied fix back out by applying its inverse, as one undoable
 * change, which returns the finding to undecided. Offered only while the fix
 * holds; refused when the inverse no longer applies or would leave the
 * protocol invalid.
 */
export const undoFix =
  (findingId: string): Thunk<Promise<DecisionResult>> =>
  async (dispatch, getState) => {
    const found = findStored(getState, findingId);
    if (found === null) return refused('no_review');
    if (found === undefined) return refused('not_found');
    const protocol = getProtocol(getState());
    if (!protocol) return refused('no_review');
    const { stored } = found;
    if (!fixHolds(stored, protocol) || stored.inverse === null) {
      return refused('not_fixed');
    }
    if (!getProtocolOwnedHere(getState())) return refused('not_owned');
    const edit = await editProtocol(protocol, stored.inverse);
    // Another protocol opened, or this review was dismissed or replaced,
    // while the edit was worked out: nothing here is about what is open now,
    // so nothing is dispatched or saved.
    if (
      !holdsReview(
        getState,
        found.record.protocolId,
        found.record.review?.reviewId,
      )
    ) {
      return refused('no_review');
    }
    if (!edit.ok) {
      dispatch(
        actions.fixChecked({
          findingId,
          check: { protocol, kind: 'undo', valid: false },
        }),
      );
      return refused(edit.reason);
    }
    const committed = commitProtocolEdit(
      dispatch,
      getState,
      protocol,
      edit.protocol,
    );
    if (typeof committed === 'string') return refused(committed);
    dispatch(
      actions.fixChecked({
        findingId,
        check: { protocol: committed, kind: 'fix', valid: true },
      }),
    );
    // The record of the applied fix stays as it is, as it does when the app's
    // own Undo takes a fix back: what the fix wrote no longer holds, so the
    // finding reads as undecided, and it reads as fixed again (with its Undo)
    // if the app's Undo puts the fix back. That is the only way a fix the
    // researcher adjusted can be recognised, since the review's own edits
    // differ from what was applied.
    captureReviewDecision(decisionPayload('undecided', stored.finding));
    void dispatch(checkFixAvailability());
    return { ok: true };
  };

/**
 * Records whether the researcher found a problem useful, and why not when
 * they said; null takes the rating back. It is sent to the team with the rest
 * of the feedback, whether or not the review was shared.
 */
export const rateFinding =
  (
    findingId: string,
    rating: FeedbackRating | null,
    reason: FeedbackReason | null = null,
  ): Thunk<Promise<DecisionResult>> =>
  async (dispatch, getState) => {
    const found = findStored(getState, findingId);
    if (found === null) return refused('no_review');
    if (found === undefined) return refused('not_found');
    const saved = await saveRecord(
      dispatch,
      getState,
      mapFinding(found.record, findingId, (stored) => ({
        ...stored,
        rating:
          rating === null
            ? null
            : { rating, reason: rating === 'not_useful' ? reason : null },
      })),
      { schedule: true },
    );
    if (!saved) return refused('not_owned');
    return { ok: true };
  };

/**
 * What became of written feedback: sent, not recorded because another tab
 * owns the protocol, or recorded but not accepted by the relay. Feedback that
 * failed is sent again with the next send.
 */
export type CommentResult = 'sent' | 'refused' | 'failed';

/**
 * Records what the researcher wrote about the review as a whole, shared or
 * not, and sends it now with the rest of the feedback. An empty comment takes
 * the one sent before back. What is sent is worked out from the record as it
 * is saved, so a protocol switched to while the record is written does not
 * stop it.
 */
export const commentOnReview =
  (comment: string): Thunk<Promise<CommentResult>> =>
  async (dispatch, getState) => {
    const active = activeReview(getState());
    if (!active) return 'refused';
    const recorded = comment.trim().slice(0, FEEDBACK_COMMENT_MAX_LENGTH);
    const record = {
      ...active.record,
      review: {
        ...active.review,
        comment: recorded,
        feedbackId: active.review.feedbackId ?? randomUUID(),
      },
    };
    const due = dueFeedback(getState(), { record, review: record.review });
    const covered = scheduled;
    const saved = await saveRecord(dispatch, getState, record);
    if (!saved) return 'refused';
    if (!due) return 'sent';
    // A send scheduled by a change made during the save stays scheduled.
    if (scheduled === covered) cancelScheduledFeedback();
    const accepted = await deliverFeedback(dispatch, getState, due);
    return !due.comment || accepted.comment !== null ? 'sent' : 'failed';
  };

/** How long after the last change feedback is sent, in milliseconds. */
const FEEDBACK_DELAY_MS = 3000;

/**
 * The send waiting for the researcher to stop making changes, with the
 * feedback that was due when it was asked for (null when none was yet, or the
 * protocol was still loading).
 */
let scheduled: {
  timer: ReturnType<typeof setTimeout>;
  due: DueFeedback | null;
} | null = null;

const cancelScheduledFeedback = () => {
  if (scheduled !== null) clearTimeout(scheduled.timer);
  scheduled = null;
};

/**
 * Sends the feedback a little after the last change, so that a run of
 * choices is sent once, as it ends up. Asked for wherever the feedback may have
 * changed; what is due is worked out again when the time comes.
 */
const scheduleFeedback = (dispatch: AppDispatch, getState: GetState) => {
  cancelScheduledFeedback();
  if (!selectRecord(getState())?.review) return;
  const due = dueFeedback(getState());
  if (due) keepFeedbackId(dispatch, getState, due);
  scheduled = {
    due,
    timer: setTimeout(() => {
      scheduled = null;
      void dispatch(sendFeedback());
    }, FEEDBACK_DELAY_MS),
  };
};

/**
 * Sends at once the feedback a scheduled send was waiting to send, as it was
 * when last asked for: for a protocol that is being closed or switched away
 * from, whose record may be deleted before it is opened again.
 */
const flushScheduledFeedback = (dispatch: AppDispatch, getState: GetState) => {
  const due = scheduled?.due ?? null;
  cancelScheduledFeedback();
  if (due) void deliverFeedback(dispatch, getState, due);
};

/**
 * Saves the `feedbackId` made for a review saved without one before any of
 * its feedback is sent, so that a send finishing after the protocol closed
 * cannot leave it unsaved and the same answers sent again under another id.
 */
const keepFeedbackId = (
  dispatch: AppDispatch,
  getState: GetState,
  due: DueFeedback,
) => {
  if (due.review.feedbackId !== undefined) return;
  const active = activeReview(getState());
  if (active?.review.reviewId !== due.review.reviewId) return;
  void saveRecord(dispatch, getState, {
    ...active.record,
    review: { ...active.review, feedbackId: due.feedbackId },
  });
};

type DueFeedback = {
  protocolId: string;
  review: StoredReview;
  /** What the review's submission ids are made from (see `SurveySubject`). */
  submissionKey: string;
  /** The review's `feedbackId`, made here for a review saved without one. */
  feedbackId: string;
  /** The problems whose feedback differs from what was last sent. */
  findings: { finding: Finding; feedback: FindingFeedback }[];
  /** The comment, when it differs from what was last sent. */
  comment: string | null;
};

/**
 * The feedback due on a review of the active protocol (the stored one unless
 * another is given), or null when none is: only from the tab that owns the
 * protocol, and only what differs from what was last sent.
 */
const dueFeedback = (
  state: RootState,
  active = activeReview(state),
): DueFeedback | null => {
  const protocol = getProtocol(state);
  if (!protocol || !active || !getProtocolOwnedHere(state)) return null;
  const { record, review } = active;
  const sent = review.feedbackSent;
  const findings = review.findings
    .map((stored) => ({
      finding: stored.finding,
      feedback: findingFeedback(stored, protocol),
    }))
    .filter(({ finding, feedback }) => {
      const before = sent?.findings[finding.id];
      if (sameFindingFeedback(feedback, before)) return false;
      // An unshared review's outcomes already go out as decision events, so
      // only a problem that is or was rated is sent from it.
      return (
        review.shared === true || feedback.rating !== null || !!before?.rating
      );
    });
  const comment = review.comment ?? '';
  const commentDue = comment !== (sent?.comment ?? '');
  if (findings.length === 0 && !commentDue) return null;
  const feedbackId = review.feedbackId ?? randomUUID();
  return {
    protocolId: record.protocolId,
    review,
    submissionKey: review.shared === true ? review.reviewId : feedbackId,
    feedbackId,
    findings,
    comment: commentDue ? comment : null,
  };
};

/** Whether the relay accepted an event. */
const delivered = (sending: Promise<void>) =>
  sending.then(
    () => true,
    () => false,
  );

/** What the relay accepted of one send. */
type AcceptedFeedback = {
  findings: Record<string, FindingFeedback>;
  /** The comment, when it was due and accepted. */
  comment: string | null;
};

/**
 * Sends each part of `due` and resolves to the parts the relay accepted. A
 * part it did not accept stays due, to go with the next send.
 */
const sendDueFeedback = async ({
  review,
  submissionKey,
  findings,
  comment,
}: DueFeedback): Promise<AcceptedFeedback> => {
  const subject = {
    reviewId: review.reviewId,
    submissionKey,
    shared: review.shared === true,
    provider: review.provider ?? DEFAULT_REVIEW_PROVIDER,
  };
  const [findingsSent, commentSent] = await Promise.all([
    Promise.all(
      findings.map((due) =>
        delivered(sendFindingFeedback({ ...subject, ...due })),
      ),
    ),
    comment === null
      ? Promise.resolve(false)
      : delivered(sendReviewComment({ ...subject, comment })),
  ]);
  return {
    findings: Object.fromEntries(
      findings.flatMap(({ finding, feedback }, index) =>
        findingsSent[index] ? [[finding.id, feedback]] : [],
      ),
    ),
    comment: commentSent ? comment : null,
  };
};

/**
 * Sends go one at a time, in the order they were asked for, so that a later
 * answer cannot reach PostHog before an earlier one for the same response.
 */
let sendQueue: Promise<unknown> = Promise.resolve();

/**
 * Sends `due` after any send before it, then notes what the relay accepted on
 * the review's record: onto the record as it is then, so a change made while
 * the events were on their way is kept. When that review is no longer the
 * active protocol's, nothing is noted, and it is sent again (under the same
 * submission ids) when the protocol is next opened.
 */
const deliverFeedback = (
  dispatch: AppDispatch,
  getState: GetState,
  due: DueFeedback,
): Promise<AcceptedFeedback> => {
  const run = sendQueue.then(async () => {
    const accepted = await sendDueFeedback(due);
    const now = activeReview(getState());
    if (
      now?.record.protocolId === due.protocolId &&
      now.review.reviewId === due.review.reviewId
    ) {
      const before = now.review.feedbackSent ?? { findings: {}, comment: '' };
      await saveRecord(dispatch, getState, {
        ...now.record,
        review: {
          ...now.review,
          feedbackId: now.review.feedbackId ?? due.feedbackId,
          feedbackSent: {
            findings: { ...before.findings, ...accepted.findings },
            comment: accepted.comment ?? before.comment,
          },
        },
      });
    }
    return accepted;
  });
  sendQueue = run.catch(() => undefined);
  return run;
};

/**
 * Sends the feedback on the active protocol's review now, if any is due
 * (`dueFeedback`): each problem that changed, and the comment if it did,
 * then remembers what was sent.
 */
export const sendFeedback =
  (): Thunk<Promise<void>> => async (dispatch, getState) => {
    cancelScheduledFeedback();
    const due = dueFeedback(getState());
    if (!due) return;
    keepFeedbackId(dispatch, getState, due);
    await deliverFeedback(dispatch, getState, due);
  };

/** The researcher's choice about sharing reviews with the team; kept between reviews. */
export const setShareReviews =
  (share: boolean): Thunk<Promise<void>> =>
  async (dispatch, getState) => {
    const protocolId = getActiveProtocolId(getState());
    if (protocolId === null) return;
    const record = await activeRecord(dispatch, getState, protocolId);
    // The choice was made for this protocol; one opened meanwhile is not it.
    if (!isStillActive(getState(), protocolId)) return;
    await saveRecord(dispatch, getState, { ...record, shareReviews: share });
  };

/**
 * Notes which applied fixes the protocol, as it stands now, shows taken back
 * out, and which it shows put back. Called on every change to the protocol,
 * because what a later state holds cannot say it: an adjusted fix and a fix
 * that was undone and then written over by hand hold the same.
 */
const noteFixesTakenOut = (dispatch: AppDispatch, getState: GetState) => {
  const protocol = getProtocol(getState());
  const active = activeReview(getState());
  if (!protocol || !active) return;
  const { record, review } = active;
  const reviewed = protocolAsReviewed(protocol);
  let changed = false;
  const findings = review.findings.map((stored) => {
    if (stored.decision !== 'fix' || !stored.written) return stored;
    const was = stored.takenOut === true;
    const takenOut = was
      ? !writtenHolds(reviewed, stored.written)
      : !writtenStands(reviewed, stored.written);
    if (takenOut === was) return stored;
    changed = true;
    return { ...stored, takenOut };
  });
  if (!changed) return;
  void saveRecord(dispatch, getState, {
    ...record,
    review: { ...review, findings },
  });
};

let checking: Promise<void> | null = null;
let checkAgain = false;

/**
 * Whether applying `operations` to `protocol` leaves a valid protocol. Never
 * throws: a finding whose edits cannot even be worked through is not
 * available, and the pass goes on to the next.
 */
const checkEdit = async (
  protocol: CurrentProtocol,
  operations: StoredFinding['operations'],
): Promise<boolean> => {
  try {
    return (await editProtocol(protocol, operations)).ok;
  } catch {
    return false;
  }
};

const runChecks = async (dispatch: AppDispatch, getState: GetState) => {
  const protocol = getProtocol(getState());
  const record = selectRecord(getState());
  if (!protocol || !record?.review) return;
  for (const stored of record.review.findings) {
    // A newer protocol makes the rest of this pass moot; the next pass is
    // asked for by whoever changed it.
    if (getProtocol(getState()) !== protocol) return;
    const { checks } = selectReview(getState());
    const id = stored.finding.id;
    let kind: FixCheck['kind'];
    let operations: StoredFinding['operations'];
    try {
      const status = statusOf(stored, protocol);
      if (status === 'fixed') {
        if (
          stored.inverse === null ||
          !fixHolds(stored, protocol) ||
          checkResult(checks, id, protocol, 'undo') !== null
        ) {
          continue;
        }
        kind = 'undo';
        operations = stored.inverse;
      } else {
        if (
          status === 'dismissed' ||
          availabilityOf(stored, protocol, checks) !== 'checking'
        ) {
          continue;
        }
        kind = 'fix';
        operations = stored.operations;
      }
    } catch {
      dispatch(
        actions.fixChecked({
          findingId: id,
          check: { protocol, kind: 'fix', valid: false },
        }),
      );
      continue;
    }
    // oxlint-disable-next-line no-await-in-loop -- one validation at a time keeps the editor responsive
    const valid = await checkEdit(protocol, operations);
    // The answer is about `protocol` and this review only: if either moved
    // on while it was worked out (another protocol opened, an edit, a new
    // review), it answers nothing now, and whoever moved it asks again.
    const now = selectRecord(getState());
    if (
      getProtocol(getState()) !== protocol ||
      now?.protocolId !== record.protocolId ||
      now.review?.reviewId !== record.review.reviewId
    ) {
      return;
    }
    // Nor does it answer the question if the finding was decided meanwhile.
    // A fix that still fits once it is applied (a move does) is asked about
    // as a fix just before its decision is recorded; that answer must not
    // replace the Undo check the decision recorded.
    const latest = now.review.findings.find(
      (candidate) => candidate.finding.id === id,
    );
    if (
      !latest ||
      (statusOf(latest, protocol) === 'fixed') !== (kind === 'undo')
    ) {
      continue;
    }
    dispatch(
      actions.fixChecked({ findingId: id, check: { protocol, kind, valid } }),
    );
  }
};

/**
 * Works out, for the protocol as it stands, whether each fitting fix leaves a
 * valid protocol (and whether each applied fix's Undo does), one finding at a
 * time. Until a finding's answer arrives its availability reads `checking`.
 *
 * Call it whenever the findings are on screen and the protocol changes; calls
 * that overlap a pass run one more pass after it, not one each.
 */
export const checkFixAvailability =
  (): Thunk<Promise<void>> => async (dispatch, getState) => {
    if (checking) {
      checkAgain = true;
      await checking;
      return;
    }
    checking = (async () => {
      do {
        checkAgain = false;
        // oxlint-disable-next-line no-await-in-loop -- passes run one after another by design
        await runChecks(dispatch, getState);
      } while (checkAgain);
    })();
    try {
      await checking;
    } finally {
      checking = null;
    }
  };

/**
 * Brings the review up to date with a protocol that has just changed: notes
 * the fixes the change took back out or put back, then checks every fix
 * again. Dispatched by `keepProtocolReviewOnActiveProtocol`.
 */
export const reviewProtocolChanged =
  (): Thunk<Promise<void>> => async (dispatch, getState) => {
    noteFixesTakenOut(dispatch, getState);
    // The change may have made or unmade a fix, which the feedback says.
    scheduleFeedback(dispatch, getState);
    await dispatch(checkFixAvailability());
  };
