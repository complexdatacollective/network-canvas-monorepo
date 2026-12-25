import type {
  Finding,
  ProviderAvailability,
  ReviewErrorCode,
  ReviewProvider,
  ReviewQuota,
  ReviewResult,
} from '@codaco/protocol-builder-core/review/contract';
import {
  fixFits,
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
  recordFix,
} from '@codaco/protocol-builder-core/review/protocolFix';
import {
  emptyReviewRecord,
  type FindingDecision,
  type StoredFinding,
  type StoredOperation,
  type StoredReviewRecord,
} from '@codaco/protocol-builder-core/review/record';
import {
  FEEDBACK_COMMENT_MAX_LENGTH,
  type FeedbackRating,
  type FeedbackReason,
  type FindingFeedback,
} from '@codaco/protocol-builder-core/review/reviewFeedback';
import {
  completeStudyContext,
  parseProtocolReviewSettings,
} from '@codaco/protocol-builder-core/review/settings';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { randomUUID, type StudyContext } from '@codaco/shared-consts';

import type {
  EditOutcome,
  ProtocolEditorHost,
  Readable,
} from '../host/editorHost.ts';
import type { OpenStageStore } from '../stagePage/openStageStore.ts';
import { applyFixEdits, type FixEdits } from './describeFix.ts';
import { type DueFeedback, dueFeedback } from './dueFeedback.ts';
import {
  availabilityOf,
  checkResult,
  countFindings,
  describeFindings,
  type FixCheck,
  type FixChecks,
  fixHolds,
  type ReviewFindingCounts,
  type ReviewFindingView,
  statusOf,
} from './reviewFindings.ts';
import {
  currentReviewTarget,
  DEFAULT_REVIEW_PROVIDER,
  isBudgetCode,
  type ReviewRun,
  reviewStartBlock,
  type ReviewStartBlock,
  type SpentProviders,
} from './reviewRun.ts';

/** What the browser keeps about reviews, whichever protocol is open. */
export type ReviewBrowserSettings = Readonly<{
  writer: ReviewWriter;
  /** Never sent to the host's server, and never written into a protocol. */
  ownModel: OwnModelSettings | null;
}>;

export type ReviewRequestInput = Readonly<{
  provider: ReviewProvider;
  /** Whether the researcher chose to share the review. */
  share: boolean;
  /** The language that the findings are written in. */
  locale: string;
  studyContext: StudyContext;
  protocol: CurrentProtocol;
  /** Characters received so far. Both numbers only increase. */
  onProgress?: (progress: { received: number; thinking: number }) => void;
}>;

export type ReviewOutcome =
  | { kind: 'result'; result: ReviewResult }
  | { kind: 'error'; code: ReviewErrorCode; retryAt: string | null }
  | { kind: 'aborted' };

/** `null` when the service could not be asked. */
export type ProviderStatusOutcome = readonly ProviderAvailability[] | null;

/** The reviews that the host's own service writes. */
export type HostedReviewService = Readonly<{
  /** The first is asked until the researcher chooses another. */
  providers: readonly ReviewProvider[];
  /** What the screen calls each provider and the model that it uses. */
  providerNames: Readonly<
    Record<ReviewProvider, Readonly<{ company: string; model: string }>>
  >;
  /** The reviews that one browser may start in an hour. */
  reviewsPerHour: number;
  /** How long the service keeps a review that was shared, in days. */
  sharedReviewRetentionDays: number;
  request: (
    input: ReviewRequestInput,
    signal: AbortSignal,
  ) => Promise<ReviewOutcome>;
  providerStatus: (signal: AbortSignal) => Promise<ProviderStatusOutcome>;
  /**
   * As the service last reported it. The service counts a review that was
   * stopped too, so the host counts one when the request's signal aborts.
   */
  quota: Readable<ReviewQuota | null>;
}>;

/** The review that feedback is about. */
export type ReviewFeedbackSubject = Readonly<{
  reviewId: string;
  /**
   * What identifies the feedback when it is sent again. It differs from the
   * review's id when the review was not shared, so that the two cannot be
   * matched.
   */
  submissionKey: string;
  shared: boolean;
  provider: ReviewWriter | undefined;
}>;

export type FeedbackSendOutcome = 'sent' | 'failed';

export type ReviewFeedbackService = Readonly<{
  sendFinding: (
    input: ReviewFeedbackSubject &
      Readonly<{
        finding: Pick<Finding, 'id' | 'severity' | 'category'>;
        feedback: FindingFeedback;
      }>,
  ) => Promise<FeedbackSendOutcome>;
  /** An empty comment takes back the one that was sent before. */
  sendComment: (
    input: ReviewFeedbackSubject & Readonly<{ comment: string }>,
  ) => Promise<FeedbackSendOutcome>;
}>;

type ReviewSummary = Readonly<{
  reviewId: string;
  createdAt: number;
  /** The language that the review is written in. */
  locale: string;
  /** The language that its fixes write; null for a review saved before that was kept. */
  defaultLocale: string | null;
}>;

export type ReviewSessionState = Readonly<{
  /** Until the record has been read, "no review" is not yet an answer. */
  recordRead: boolean;
  /** Whether the protocol has the review turned on. */
  enabled: boolean;
  /** The study details of the protocol, once they are complete. */
  studyContext: StudyContext | undefined;
  /** Whether to share reviews of this protocol; null until it is chosen. */
  shareReviews: boolean | null;
  run: ReviewRun;
  /** Empty when the host has no service of its own. */
  providers: readonly ReviewProvider[];
  spent: SpentProviders;
  /** As the service last reported it. */
  quota: ReviewQuota | null;
  /** The service's limit; 0 when the host has no service. */
  reviewsPerHour: number;
  /** Who the researcher chose, in this browser, to write their reviews. */
  writer: ReviewWriter;
  ownModel: OwnModelSettings | null;
  summary: ReviewSummary | null;
  /** What the researcher last wrote about the review as a whole. */
  comment: string;
  /** The comment that the service last accepted; empty when none. */
  commentSent: string;
  findings: readonly ReviewFindingView[];
  counts: ReviewFindingCounts;
}>;

type StartReviewRefusal = 'offline' | ReviewStartBlock['code'];

export type StartReviewResult =
  | { status: 'refused'; reason: StartReviewRefusal }
  | { status: 'completed'; findingCount: number }
  | ({ status: 'failed' } & ReviewFailure)
  | { status: 'cancelled' }
  /** Without the right to edit, no review is asked for and none is saved. */
  | { status: 'notEditing' };

export type DecisionRefusal =
  /** No review is loaded for the protocol. */
  | 'no_review'
  | 'not_found'
  /** The researcher may not change the protocol now. */
  | 'not_owned'
  /** The fix no longer fits: the researcher changed what it edits. */
  | 'changed'
  /** The edits do not apply, or leave the protocol invalid. */
  | 'invalid'
  /** The fix is applied and holds: Undo it instead. */
  | 'fixed'
  /** Undo was asked of a fix that is not applied. */
  | 'not_fixed'
  /** The host could not save the change. */
  | 'failed';

type DecisionResult = { ok: true } | { ok: false; reason: DecisionRefusal };

/**
 * What became of written feedback: sent, not recorded because the researcher
 * may not write now, or recorded but not accepted by the service. Feedback
 * that failed is sent again with the next send.
 */
type CommentResult = 'sent' | 'refused' | 'failed';

/** What happened in a session, for a host that counts it. */
export type ReviewSessionEvent =
  | Readonly<{ type: 'started'; share: boolean; provider: ReviewWriter }>
  | Readonly<{
      type: 'completed';
      findings: readonly Finding[];
      durationMs: number;
      provider: ReviewWriter;
    }>
  | Readonly<{ type: 'failed'; failure: ReviewFailure }>
  | Readonly<{
      type: 'decision';
      decision: FindingDecision;
      finding: Finding;
    }>;

type ReviewSessionOptions = Readonly<{
  /** The language that a review started now is written in. */
  locale: () => string;
  /** The stage editor whose draft a fix must not leave behind. */
  openStage?: Pick<OpenStageStore, 'openStageId' | 'carryIntoOpenStage'>;
  onEvent?: (event: ReviewSessionEvent) => void;
}>;

/** The review of the protocol that was open when the session was created. */
export type ReviewSession = Readable<ReviewSessionState> &
  Readonly<{
    /** Resolves when the review ends, however it ends. */
    start: () => Promise<StartReviewResult>;
    /** Stops the running review. Nothing is saved. */
    cancel: () => void;
    /**
     * Removes the review, and answers whether it did. The changes that its
     * fixes made to the protocol stay.
     */
    dismiss: () => Promise<boolean>;
    dismissFailure: () => void;
    /**
     * Records the researcher's choice for one finding:
     * - `fix` applies its edits now, as one step that can be undone;
     * - `mine` keeps it on the list as theirs to do, and `done` as done;
     * - `dismissed` puts it away;
     * - `undecided` restores it.
     *
     * A fix that is applied and holds is taken back with `undoFix`.
     */
    decide: (
      id: string,
      decision: FindingDecision,
      edits?: FixEdits,
    ) => Promise<DecisionResult>;
    /** Takes an applied fix back out, as one step that can be undone. */
    undoFix: (id: string) => Promise<DecisionResult>;
    chooseWriter: (writer: ReviewWriter) => void;
    /** Keeps the researcher's own model in this browser, and nowhere else. */
    saveOwnModel: (settings: OwnModelSettings) => void;
    setShareReviews: (share: boolean) => Promise<void>;
    /** Asks the service which providers have budget left. */
    refreshProviders: () => Promise<void>;
    /** `null` takes the rating back. */
    rate: (
      id: string,
      rating: FeedbackRating | null,
      reason?: FeedbackReason | null,
    ) => Promise<DecisionResult>;
    /** An empty comment takes back the one that was sent before. */
    comment: (text: string) => Promise<CommentResult>;
    /** Stops a running review and sends the feedback that was waiting. */
    dispose: () => void;
  }>;

/**
 * What stands in for an API key in the protocol as sent. A key is the one
 * resource whose content the protocol itself contains, and it is a
 * credential: it is never sent for review.
 */
export const WITHHELD_API_KEY = '[API key, not sent for review]';

/**
 * The protocol as sent: without `experiments` and with every API key's value
 * withheld. The study details travel separately; fix targets are still
 * recorded against the full protocol.
 */
const protocolForReview = (protocol: CurrentProtocol): CurrentProtocol => {
  const { experiments: _experiments, ...rest } = protocol;
  if (!rest.assetManifest) return rest;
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

const refused = (
  reason: DecisionRefusal,
): Extract<DecisionResult, { ok: false }> => ({ ok: false, reason });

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
 * Whether `to` removes the stage that an editor has open, or changes its
 * interface (which swaps the editor for another). Either would take the
 * editor's unsaved draft with it, and Undo restores only the saved stage, so
 * such an edit is left to the researcher.
 */
const losesOpenStage = (
  openStageId: string | null,
  from: CurrentProtocol,
  to: CurrentProtocol,
) => {
  const before = from.stages.find((stage) => stage.id === openStageId);
  const after = to.stages.find((stage) => stage.id === openStageId);
  return before !== undefined && after?.type !== before.type;
};

/** How long after the last change feedback is sent, in milliseconds. */
const FEEDBACK_DELAY_MS = 3000;

/** How often an edit is planned again because the protocol keeps changing. */
const MAX_PLANS = 5;

/** What the service accepted of one send. */
type AcceptedFeedback = {
  findings: Record<string, FindingFeedback>;
  /** The comment, when it was due and accepted. */
  comment: string | null;
};

/**
 * Sends go one at a time, in the order they were asked for, so that a later
 * answer cannot arrive before an earlier one for the same response. Shared by
 * every session, because a protocol that closes leaves its last send behind.
 */
let sendQueue: Promise<unknown> = Promise.resolve();

/** What each service last said about its budgets, whichever protocol is open. */
const spentByService = new WeakMap<HostedReviewService, SpentProviders>();

const NONE_SPENT: SpentProviders = {};
const NO_PROVIDERS: readonly ReviewProvider[] = [];

type EditPlan = Readonly<{
  operations: readonly StoredOperation[];
  /** Whether a plan that fails says that the finding's own edits do not work. */
  asSuggested: boolean;
  edited?: boolean;
}>;

/**
 * Whether applying `operations` to `protocol` leaves a valid protocol. Never
 * throws: a finding whose edits cannot even be worked through is not
 * available, and the pass goes on to the next.
 */
const checkEdit = async (
  protocol: CurrentProtocol,
  operations: readonly StoredOperation[],
): Promise<boolean> => {
  try {
    return (await editProtocol(protocol, operations)).ok;
  } catch {
    return false;
  }
};

type RunOutcome =
  | { kind: 'aborted' }
  | { kind: 'error'; failure: ReviewFailure }
  | { kind: 'result'; reviewId: string; findings: Finding[] };

const requestFromOwnModel = async (
  ownModel: OwnModelSettings,
  {
    locale: written,
    studyContext,
    protocol,
    onProgress,
  }: Omit<ReviewRequestInput, 'provider'>,
  stageNumbers: boolean,
  signal: AbortSignal,
): Promise<RunOutcome> => {
  const answer = await requestOwnModelReview({
    settings: ownModel,
    request: { locale: written, studyContext, protocol },
    stageNumbers,
    signal,
    onProgress,
  });
  if (answer.kind === 'result') {
    return {
      kind: 'result',
      reviewId: randomUUID(),
      findings: answer.findings,
    };
  }
  if (answer.kind === 'aborted') return answer;
  return {
    kind: 'error',
    failure: { provider: OWN_MODEL, code: answer.code },
  };
};

const wasAccepted = (sending: Promise<FeedbackSendOutcome>) =>
  sending.then(
    (outcome) => outcome === 'sent',
    () => false,
  );

/**
 * Keeps the automated review of the host's open protocol: its record, a
 * running review, and whether each fix can be made. It lasts for as long as
 * that protocol is open, not only while its screen is, so a review survives
 * the researcher moving between pages; the host disposes of it. A session
 * whose protocol is no longer the open one disposes of itself.
 *
 * A stored record goes to `review.storage` and nowhere else. Only while the
 * researcher may edit is anything written: whoever edits instead may have
 * changed the record since this session read it.
 */
export function createReviewSession(
  host: Pick<
    ProtocolEditorHost,
    'protocol' | 'edit' | 'review' | 'reportError' | 'numbersStages'
  >,
  { locale, openStage, onEvent }: ReviewSessionOptions,
): ReviewSession {
  const { storage, hosted, feedback } = host.review;
  const { protocolId } = host.protocol.getSnapshot();
  const providers = hosted?.providers ?? NO_PROVIDERS;
  const listeners = new Set<() => void>();
  const lifetime = new AbortController();

  let shown = host.protocol.getSnapshot();
  let settings = storage.readSettings();
  let spent: SpentProviders =
    (hosted && spentByService.get(hosted)) ?? NONE_SPENT;
  let record: StoredReviewRecord | null = null;
  /** Counts the saves, so that a read does not replace what was saved since. */
  let saves = 0;
  let run: ReviewRun = { status: 'idle' };
  let inflight: AbortController | null = null;
  let checks: FixChecks = {};
  let state: ReviewSessionState | null = null;

  const isDisposed = () => lifetime.signal.aborted;

  /** The session's protocol as it now is, also after another one is open. */
  const current = () => {
    const snapshot = host.protocol.getSnapshot();
    if (snapshot.protocolId === protocolId) shown = snapshot;
    return shown;
  };
  const mayWrite = () => !isDisposed() && current().access.state === 'editing';

  const announce = () => {
    state = null;
    for (const listener of Array.from(listeners)) listener();
  };
  const setRun = (next: ReviewRun) => {
    run = next;
    announce();
  };
  const setRecord = (next: StoredReviewRecord) => {
    if (record?.review?.reviewId !== next.review?.reviewId) checks = {};
    record = next;
    announce();
  };
  const setCheck = (findingId: string, check: FixCheck) => {
    checks = { ...checks, [findingId]: check };
    announce();
  };

  // -------------------------------------------------------------------------
  // The state

  let described: Readonly<{
    protocol: CurrentProtocol;
    review: StoredReviewRecord['review'] | undefined;
    checks: FixChecks;
    findings: readonly ReviewFindingView[];
    counts: ReviewFindingCounts;
  }> | null = null;

  const describe = (protocol: CurrentProtocol) => {
    const review = record?.review;
    if (
      described?.protocol !== protocol ||
      described.review !== review ||
      described.checks !== checks
    ) {
      const findings = review
        ? describeFindings(protocol, review, checks, host.numbersStages)
        : [];
      described = {
        protocol,
        review,
        checks,
        findings,
        counts: countFindings(findings),
      };
    }
    return described;
  };

  let describedStudy: Readonly<{
    experiments: CurrentProtocol['experiments'];
    studyContext: StudyContext | undefined;
  }> | null = null;
  const studyContextOf = ({ experiments }: CurrentProtocol) => {
    if (describedStudy?.experiments !== experiments || !describedStudy) {
      describedStudy = {
        experiments,
        studyContext: completeStudyContext(
          parseProtocolReviewSettings(experiments?.protocolReview).studyDetails,
        ),
      };
    }
    return describedStudy.studyContext;
  };

  let stateProtocol: CurrentProtocol | null = null;
  let stateQuota: ReviewQuota | null = null;
  const getSnapshot = (): ReviewSessionState => {
    const { protocol } = current();
    const quota = hosted?.quota.getSnapshot() ?? null;
    if (state !== null && stateProtocol === protocol && stateQuota === quota) {
      return state;
    }
    stateProtocol = protocol;
    stateQuota = quota;
    const review = record?.review ?? null;
    const { findings, counts } = describe(protocol);
    state = {
      recordRead: record !== null,
      enabled: protocol.experiments?.protocolReview !== undefined,
      studyContext: studyContextOf(protocol),
      shareReviews: record?.shareReviews ?? null,
      run,
      providers,
      spent,
      quota,
      reviewsPerHour: hosted?.reviewsPerHour ?? 0,
      writer: hosted === undefined ? OWN_MODEL : settings.writer,
      ownModel: settings.ownModel,
      summary: review && {
        reviewId: review.reviewId,
        createdAt: review.createdAt,
        locale: review.locale,
        defaultLocale: review.defaultLocale ?? null,
      },
      comment: review?.comment ?? '',
      commentSent: review?.feedbackSent?.comment ?? '',
      findings,
      counts,
    };
    return state;
  };

  // -------------------------------------------------------------------------
  // The record

  const readRecord = async () => {
    const savesBefore = saves;
    let found: StoredReviewRecord;
    try {
      found = await storage.read(protocolId);
    } catch (error) {
      host.reportError(error, 'protocolReviewRead');
      if (record !== null) return;
      found = emptyReviewRecord(protocolId);
    }
    if (isDisposed()) return;
    if (record === null || saves === savesBefore) setRecord(found);
    // Nothing has checked these fixes against the protocol yet.
    void checkFixes();
    scheduleFeedback();
  };

  const store = async (next: StoredReviewRecord) => {
    try {
      await storage.write(next);
    } catch (error) {
      host.reportError(error, 'protocolReviewWrite');
    }
  };

  /** Saves the record, and answers whether it did. */
  const save = async (
    next: StoredReviewRecord,
    { schedule = false }: Readonly<{ schedule?: boolean }> = {},
  ): Promise<boolean> => {
    if (!mayWrite()) return false;
    saves += 1;
    setRecord(next);
    const writing = store(next);
    // Scheduled before the write is awaited, so a protocol closed meanwhile
    // still sends the feedback that the change made due.
    if (schedule) scheduleFeedback();
    await writing;
    return true;
  };

  const findStored = (findingId: string) => {
    if (isDisposed() || !record?.review) return refused('no_review');
    const stored = record.review.findings.find(
      (candidate) => candidate.finding.id === findingId,
    );
    return stored
      ? { ok: true as const, record, review: record.review, stored }
      : refused('not_found');
  };

  // -------------------------------------------------------------------------
  // Feedback

  /**
   * The send waiting for the researcher to stop making changes, with the
   * feedback that was due when it was asked for.
   */
  let scheduled: Readonly<{
    timer: ReturnType<typeof setTimeout>;
    due: DueFeedback | null;
  }> | null = null;

  const cancelScheduledFeedback = () => {
    if (scheduled !== null) clearTimeout(scheduled.timer);
    scheduled = null;
  };

  const feedbackDue = (from = record): DueFeedback | null =>
    feedback === undefined || from === null || !mayWrite()
      ? null
      : dueFeedback(current().protocol, from);

  /**
   * Saves the `feedbackId` made for a review saved without one before any of
   * its feedback is sent, so that a send finishing after the protocol closed
   * cannot leave it unsaved and the same answers sent again under another id.
   */
  const keepFeedbackId = (due: DueFeedback) => {
    if (due.review.feedbackId !== undefined) return;
    if (record?.review?.reviewId !== due.review.reviewId) return;
    void save({
      ...record,
      review: { ...record.review, feedbackId: due.feedbackId },
    });
  };

  /**
   * Sends the feedback a little after the last change, so that a run of
   * choices is sent once, as it ends up.
   */
  const scheduleFeedback = () => {
    cancelScheduledFeedback();
    if (feedback === undefined || !record?.review) return;
    const due = feedbackDue();
    if (due) keepFeedbackId(due);
    scheduled = {
      due,
      timer: setTimeout(() => {
        scheduled = null;
        const dueNow = feedbackDue();
        if (!dueNow) return;
        keepFeedbackId(dueNow);
        void deliverFeedback(dueNow);
      }, FEEDBACK_DELAY_MS),
    };
  };

  /** Resolves to the parts accepted. The rest stays due, for the next send. */
  const sendDueFeedback = async ({
    review,
    submissionKey,
    findings,
    comment: text,
  }: DueFeedback): Promise<AcceptedFeedback> => {
    if (feedback === undefined) return { findings: {}, comment: null };
    const subject: ReviewFeedbackSubject = {
      reviewId: review.reviewId,
      submissionKey,
      shared: review.shared === true,
      provider: review.provider ?? DEFAULT_REVIEW_PROVIDER,
    };
    const [findingsSent, commentSent] = await Promise.all([
      Promise.all(
        findings.map((due) =>
          wasAccepted(feedback.sendFinding({ ...subject, ...due })),
        ),
      ),
      text === null
        ? Promise.resolve(false)
        : wasAccepted(feedback.sendComment({ ...subject, comment: text })),
    ]);
    return {
      findings: Object.fromEntries(
        findings.flatMap(({ finding, feedback: sent }, index) =>
          findingsSent[index] ? [[finding.id, sent]] : [],
        ),
      ),
      comment: commentSent ? text : null,
    };
  };

  /**
   * Sends `due` after any send before it, then notes what was accepted onto
   * the record as it is then, so a change made meanwhile is kept. When that
   * review is no longer here, nothing is noted, and it is sent again (under
   * the same submission ids) when the protocol is next opened.
   */
  const deliverFeedback = (due: DueFeedback): Promise<AcceptedFeedback> => {
    const sending = sendQueue.then(async () => {
      const accepted = await sendDueFeedback(due);
      if (record?.review?.reviewId === due.review.reviewId) {
        const { review } = record;
        const before = review.feedbackSent ?? { findings: {}, comment: '' };
        await save({
          ...record,
          review: {
            ...review,
            feedbackId: review.feedbackId ?? due.feedbackId,
            feedbackSent: {
              findings: { ...before.findings, ...accepted.findings },
              comment: accepted.comment ?? before.comment,
            },
          },
        });
      }
      return accepted;
    });
    sendQueue = sending.catch(() => undefined);
    return sending;
  };

  // -------------------------------------------------------------------------
  // Whether each fix can be made

  /** What there is to check about a finding, or null when nothing is. */
  const questionAbout = (stored: StoredFinding, protocol: CurrentProtocol) => {
    const status = statusOf(stored, protocol);
    if (status === 'fixed') {
      return stored.inverse === null ||
        !fixHolds(stored, protocol) ||
        checkResult(checks, stored.finding.id, protocol, 'undo') !== null
        ? null
        : { kind: 'undo' as const, operations: stored.inverse };
    }
    return status === 'dismissed' ||
      availabilityOf(stored, protocol, checks) !== 'checking'
      ? null
      : { kind: 'fix' as const, operations: stored.operations };
  };

  const runChecks = async () => {
    const { protocol } = current();
    const review = record?.review;
    if (!review) return;
    for (const { finding } of review.findings) {
      // A newer protocol makes the rest of this pass moot; the next pass is
      // asked for by whoever changed it.
      if (isDisposed() || current().protocol !== protocol) return;
      const found = findStored(finding.id);
      if (!found.ok || found.review.reviewId !== review.reviewId) return;
      let question: ReturnType<typeof questionAbout>;
      try {
        question = questionAbout(found.stored, protocol);
      } catch {
        setCheck(finding.id, { protocol, kind: 'fix', valid: false });
        continue;
      }
      if (question === null) continue;
      const { kind, operations } = question;
      // oxlint-disable-next-line no-await-in-loop -- one validation at a time keeps the editor responsive
      const valid = await checkEdit(protocol, operations);
      // The answer is about `protocol` and this review only: if either moved
      // on while it was worked out, it answers nothing now, and whoever moved
      // it asks again.
      const latest = findStored(finding.id);
      if (
        current().protocol !== protocol ||
        !latest.ok ||
        latest.review.reviewId !== review.reviewId
      ) {
        return;
      }
      // Nor does it answer the question if the finding was decided meanwhile.
      // A fix that still fits once it is applied (a move does) is asked about
      // as a fix just before its decision is recorded; that answer must not
      // replace the Undo check the decision recorded.
      const fixed = statusOf(latest.stored, protocol) === 'fixed';
      if (fixed === (kind === 'undo')) {
        setCheck(finding.id, { protocol, kind, valid });
      }
    }
  };

  let checking: Promise<void> | null = null;
  let checkAgain = false;
  /** Calls that overlap a pass run one more pass after it, not one each. */
  const checkFixes = async (): Promise<void> => {
    if (checking) {
      checkAgain = true;
      await checking;
      return;
    }
    checking = (async () => {
      try {
        do {
          checkAgain = false;
          // oxlint-disable-next-line no-await-in-loop -- passes run one after another by design
          await runChecks();
        } while (checkAgain);
      } finally {
        // In the same step that ends the loop: a call between the two would
        // ask for another pass that nobody runs.
        checking = null;
      }
    })();
    await checking;
  };

  /**
   * Notes which applied fixes the protocol, as it stands now, shows taken back
   * out, and which it shows put back. Done on every change to the protocol,
   * because what a later state contains cannot say it: an adjusted fix and a
   * fix that was undone and then written over by hand look the same.
   */
  const noteFixesTakenOut = () => {
    if (!record?.review) return;
    const { review } = record;
    const reviewed = protocolAsReviewed(current().protocol);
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
    if (changed) void save({ ...record, review: { ...review, findings } });
  };

  // -------------------------------------------------------------------------
  // Running a review

  const saveSettings = (change: Partial<ReviewBrowserSettings>) => {
    settings = { ...storage.readSettings(), ...change };
    storage.writeSettings(settings);
    announce();
  };

  const refreshProviders = async () => {
    if (hosted === undefined) return;
    let reported: ProviderStatusOutcome;
    try {
      reported = await hosted.providerStatus(lifetime.signal);
    } catch (error) {
      host.reportError(error, 'protocolReviewProviders');
      return;
    }
    // An answer that does not come leaves what is known as it is.
    if (reported === null) return;
    spent = Object.fromEntries(
      reported.flatMap(({ provider, available, retryAt }) =>
        available ? [] : [[provider, { retryAt }]],
      ),
    );
    spentByService.set(hosted, spent);
    announce();
  };
  let refreshing: Promise<void> | null = null;

  const requestFrom = async (
    provider: ReviewProvider,
    input: Omit<ReviewRequestInput, 'provider'>,
    signal: AbortSignal,
  ): Promise<RunOutcome> => {
    if (hosted === undefined) return { kind: 'aborted' };
    const answer = await hosted.request({ provider, ...input }, signal);
    if (answer.kind === 'result') return { kind: 'result', ...answer.result };
    if (answer.kind === 'aborted') return answer;
    const { code, retryAt } = answer;
    return { kind: 'error', failure: { provider, code, retryAt } };
  };

  let initialRead: Promise<void> | null = null;

  const withoutRight = (): StartReviewResult => ({
    status: isDisposed() ? 'cancelled' : 'notEditing',
  });

  const start = async (): Promise<StartReviewResult> => {
    // The researcher's own model may be on this computer, which needs no
    // connection; whether its endpoint can be reached is found by asking it.
    if (
      typeof navigator !== 'undefined' &&
      !navigator.onLine &&
      currentReviewTarget(getSnapshot(), Date.now()).provider !== OWN_MODEL
    ) {
      return refuse('offline');
    }
    // Nobody else's record is written over: without the right to edit, the
    // result could not be saved, and the sharing choice may be out of date.
    if (!mayWrite()) return withoutRight();
    if (inflight) return refuse('running');
    await initialRead;

    // Everything sent comes from one protocol at one moment: this one.
    if (!mayWrite() || record === null) return withoutRight();
    const now = getSnapshot();
    const block = reviewStartBlock(now, Date.now());
    if (block !== null) return refuse(block.code);
    const { studyContext } = now;
    const target = currentReviewTarget(now, Date.now());
    // The block above has already refused both; this narrows the types.
    if (studyContext === undefined) return refuse('missing_study_context');
    if (target.provider === OWN_MODEL && target.settings === null) {
      return refuse('missing_own_model');
    }
    if (inflight) return refuse('running');

    const controller = new AbortController();
    inflight = controller;
    const { provider } = target;
    const startedAt = Date.now();
    const clears = storage.clearCount?.();
    // What is sent, and what every fix is recorded against: the protocol with
    // the wording a participant is shown written out.
    const reviewed = protocolAsReviewed(current().protocol);
    const written = locale();
    // Shared only on a choice the researcher made, and only a review the
    // service wrote: one from the researcher's own model never reaches it.
    const share =
      provider !== OWN_MODEL &&
      feedback !== undefined &&
      record.shareReviews === true;
    setRun({
      status: 'running',
      startedAt,
      received: 0,
      thinking: 0,
      provider,
    });
    onEvent?.({ type: 'started', share, provider });

    const input = {
      share,
      locale: written,
      studyContext,
      protocol: protocolForReview(reviewed),
      onProgress: (progress: { received: number; thinking: number }) => {
        if (inflight !== controller || run.status !== 'running') return;
        setRun({
          ...run,
          received: Math.max(run.received, progress.received),
          thinking: Math.max(run.thinking, progress.thinking),
        });
      },
    };
    let outcome: RunOutcome;
    try {
      outcome =
        target.provider === OWN_MODEL
          ? target.settings === null
            ? { kind: 'aborted' }
            : await requestFromOwnModel(
                target.settings,
                input,
                host.numbersStages,
                controller.signal,
              )
          : await requestFrom(target.provider, input, controller.signal);
    } catch (error) {
      host.reportError(error, 'protocolReviewRequest');
      outcome = {
        kind: 'error',
        failure:
          target.provider === OWN_MODEL
            ? { provider: OWN_MODEL, code: 'endpoint_error' }
            : {
                provider: target.provider,
                code: 'service_unavailable',
                retryAt: null,
              },
      };
    }

    // Cancelled, or the protocol closed: whoever aborted has reset the run.
    if (inflight !== controller) return { status: 'cancelled' };
    inflight = null;
    if (
      outcome.kind === 'aborted' ||
      // Every saved review was cleared while this one ran: saving it would
      // bring a record back into a library that is being emptied.
      storage.clearCount?.() !== clears
    ) {
      setRun({ status: 'idle' });
      return { status: 'cancelled' };
    }
    if (outcome.kind === 'error') {
      const { failure } = outcome;
      setRun({ status: 'failed', ...failure });
      onEvent?.({ type: 'failed', failure });
      // One provider's budget is spent: ask about the others, so the
      // researcher sees which they can choose instead.
      if (isBudgetCode(failure.code)) void session.refreshProviders();
      return { status: 'failed', ...failure };
    }

    const findings = outcome.findings.map((finding): StoredFinding => ({
      finding,
      ...recordFix(reviewed, finding.fix.operations),
      decision: 'undecided',
      inverse: null,
    }));
    const saved = await save({
      protocolId,
      // As it is now: the choice may have changed while the review ran.
      shareReviews: record.shareReviews,
      review: {
        reviewId: outcome.reviewId,
        createdAt: Date.now(),
        locale: written,
        defaultLocale: reviewed.localization.defaultLocale,
        provider,
        stageIds: reviewed.stages.map((stage) => stage.id),
        findings,
        shared: share,
        feedbackId: randomUUID(),
      },
    });
    setRun({ status: 'idle' });
    if (!saved) return withoutRight();
    void checkFixes();
    onEvent?.({
      type: 'completed',
      findings: outcome.findings,
      durationMs: Date.now() - startedAt,
      provider,
    });
    return { status: 'completed', findingCount: findings.length };
  };

  const cancel = () => {
    if (inflight === null) return;
    const stopped = inflight;
    inflight = null;
    stopped.abort();
    setRun({ status: 'idle' });
  };

  // -------------------------------------------------------------------------
  // Fixes

  /**
   * Applies an edit of a finding to the protocol as one change. `plan` says
   * what to write to a protocol, or why not; it is asked again whenever the
   * protocol changed before the edit was saved.
   */
  const applyEdit = async (
    findingId: string,
    kind: FixCheck['kind'],
    plan: (
      stored: StoredFinding,
      protocol: CurrentProtocol,
    ) => EditPlan | DecisionRefusal,
  ) => {
    const asked = findStored(findingId);
    if (!asked.ok) return asked;
    const { reviewId } = asked.review;
    for (let plans = 0; plans < MAX_PLANS; plans += 1) {
      const found = findStored(findingId);
      if (!found.ok) return found;
      const { protocol, revision } = current();
      const planned = plan(found.stored, protocol);
      if (typeof planned === 'string') return refused(planned);
      // oxlint-disable-next-line no-await-in-loop -- each plan is made on what the one before it found
      const edit = await editProtocol(protocol, planned.operations);
      // Another protocol opened, or this review was dismissed or replaced,
      // while the edit was worked out: nothing here is about what is open now.
      if (isDisposed() || record?.review?.reviewId !== reviewId) {
        return refused('no_review');
      }
      if (current().protocol !== protocol) continue;
      if (!edit.ok) {
        if (planned.asSuggested) {
          setCheck(findingId, { protocol, kind, valid: false });
        }
        return refused(edit.reason);
      }
      if (!mayWrite()) return refused('not_owned');
      if (
        losesOpenStage(
          openStage?.openStageId() ?? null,
          protocol,
          edit.protocol,
        )
      ) {
        return refused('invalid');
      }
      let outcome: EditOutcome;
      try {
        // oxlint-disable-next-line no-await-in-loop -- as above
        outcome = await host.edit({
          type: 'replaceProtocol',
          base: revision,
          protocol: edit.protocol,
        });
      } catch (error) {
        host.reportError(error, 'protocolReviewFix');
        return refused('failed');
      }
      if (outcome.status === 'readOnly') return refused('not_owned');
      if (outcome.status === 'failed') return refused('failed');
      if (outcome.status === 'refused') {
        if (outcome.refusal.kind === 'stale') continue;
        return refused('invalid');
      }
      // An editor that is open has its stage as a draft and saves the whole of
      // it: the edit goes into that draft too, or the next save from the
      // editor would write the stage back as it was before.
      try {
        openStage?.carryIntoOpenStage(
          protocolAsReviewed(protocol),
          protocolAsReviewed(outcome.protocol),
        );
      } catch (error) {
        host.reportError(error, 'protocolReview.carryIntoOpenStage');
      }
      // The edit leads from one valid protocol to another, so its opposite is
      // known to be available without another check.
      setCheck(findingId, {
        protocol: outcome.protocol,
        kind: kind === 'fix' ? 'undo' : 'fix',
        valid: true,
      });
      return { ok: true as const, edit, edited: planned.edited, before: found };
    }
    return refused('changed');
  };

  const decide: ReviewSession['decide'] = async (id, decision, edits = {}) => {
    const found = findStored(id);
    if (!found.ok) return found;
    const clears = storage.clearCount?.();
    if (decision !== 'fix') {
      if (statusOf(found.stored, current().protocol) === 'fixed') {
        return refused('fixed');
      }
      const saved = await save(
        withFinding(found.record, id, {
          decision,
          inverse: null,
          written: null,
        }),
        { schedule: true },
      );
      if (!saved) return refused('not_owned');
      onEvent?.({ type: 'decision', decision, finding: found.stored.finding });
      // A finding back on the list needs its fix checked, whatever is on
      // screen: after a reload nothing has checked it yet.
      void checkFixes();
      return { ok: true };
    }

    const applied = await applyEdit(id, 'fix', (stored, protocol) => {
      if (statusOf(stored, protocol) === 'fixed') return 'fixed';
      if (!mayWrite()) return 'not_owned';
      if (
        stored.operations.length === 0 ||
        stored.targets === null ||
        !fixStaysInBounds(stored.operations)
      ) {
        return 'invalid';
      }
      const reviewed = protocolAsReviewed(protocol);
      if (!fixFits(reviewed, stored.operations, stored.targets)) {
        return 'changed';
      }
      const operations = applyFixEdits(reviewed, stored.operations, edits);
      if (operations === null) return 'invalid';
      return {
        operations,
        asSuggested: Object.keys(edits).length === 0,
        // Opening a value to edit puts it in `edits` as suggested, so the fix
        // counts as edited only when what it writes differs from that.
        edited: !sameOperations(
          operations,
          applyFixEdits(reviewed, stored.operations, {}),
        ),
      };
    });
    if (!applied.ok) return applied;
    const { edit, edited, before } = applied;
    const latest = record?.review?.reviewId === before.review.reviewId;
    const next = withFinding(latest && record ? record : before.record, id, {
      decision: 'fix',
      inverse: edit.inverse,
      written: edit.written,
      edited,
    });
    if (isDisposed()) {
      // The protocol has the fix, so the record of its review is kept, unless
      // another review has replaced it.
      const stored = await storage.read(protocolId).catch((error: unknown) => {
        host.reportError(error, 'protocolReviewRead');
        return null;
      });
      if (stored?.review?.reviewId === before.review.reviewId) {
        await store(next);
      }
    } else if (storage.clearCount?.() === clears) {
      await save(next, { schedule: true });
    }
    // The open protocol may not be the object that the host answered with: it
    // may be a copy, or have changed since.
    void checkFixes();
    onEvent?.({
      type: 'decision',
      decision: 'fix',
      finding: before.stored.finding,
    });
    return { ok: true };
  };

  const undoFix: ReviewSession['undoFix'] = async (id) => {
    const applied = await applyEdit(id, 'undo', (stored, protocol) => {
      if (!fixHolds(stored, protocol) || stored.inverse === null) {
        return 'not_fixed';
      }
      if (!mayWrite()) return 'not_owned';
      return { operations: stored.inverse, asSuggested: true };
    });
    if (!applied.ok) return applied;
    // The record of the applied fix stays as it is, as it does when the app's
    // own Undo takes a fix back: what the fix wrote no longer holds, so the
    // finding reads as undecided, and it reads as fixed again (with its Undo)
    // if the app's Undo puts the fix back. That is the only way a fix the
    // researcher adjusted can be recognised, since the review's own edits
    // differ from what was applied.
    onEvent?.({
      type: 'decision',
      decision: 'undecided',
      finding: applied.before.stored.finding,
    });
    void checkFixes();
    return { ok: true };
  };

  const rate: ReviewSession['rate'] = async (id, rating, reason = null) => {
    const found = findStored(id);
    if (!found.ok) return found;
    const saved = await save(
      mapFinding(found.record, id, (stored) => ({
        ...stored,
        rating:
          rating === null
            ? null
            : { rating, reason: rating === 'not_useful' ? reason : null },
      })),
      { schedule: true },
    );
    return saved ? { ok: true } : refused('not_owned');
  };

  const comment: ReviewSession['comment'] = async (text) => {
    if (feedback === undefined || !record?.review) return 'refused';
    const next = {
      ...record,
      review: {
        ...record.review,
        comment: text.trim().slice(0, FEEDBACK_COMMENT_MAX_LENGTH),
        feedbackId: record.review.feedbackId ?? randomUUID(),
      },
    };
    const due = feedbackDue(next);
    const covered = scheduled;
    if (!(await save(next))) return 'refused';
    if (!due) return 'sent';
    // A send scheduled by a change made during the save stays scheduled.
    if (scheduled === covered) cancelScheduledFeedback();
    const accepted = await deliverFeedback(due);
    return !due.comment || accepted.comment !== null ? 'sent' : 'failed';
  };

  const dismiss = async () => {
    if (!record?.review) return false;
    // Feedback not yet sent goes now, as it stands: once the review is
    // removed there is nothing left here to send it from.
    const due = feedbackDue();
    const dismissed = await save({ ...record, review: null });
    if (dismissed) {
      cancelScheduledFeedback();
      // Nothing is left to retry from, so a send that fails is lost.
      if (due) void deliverFeedback(due);
    }
    return dismissed;
  };

  // -------------------------------------------------------------------------
  // Following the host

  let seenProtocol = shown.protocol;
  let couldWrite = mayWrite();

  const followProtocol = () => {
    const snapshot = host.protocol.getSnapshot();
    if (snapshot.protocolId !== protocolId) {
      dispose();
      return;
    }
    const becameWriter = !couldWrite && mayWrite();
    couldWrite = mayWrite();
    const changed = snapshot.protocol !== seenProtocol;
    seenProtocol = snapshot.protocol;
    if (changed || becameWriter) announce();
    if (becameWriter) {
      // Whoever could write until now may have saved decisions or a different
      // sharing choice since this session read the record.
      void readRecord();
    } else if (changed && record?.review) {
      noteFixesTakenOut();
      // The change may have made or unmade a fix, which the feedback says.
      scheduleFeedback();
      void checkFixes();
    }
  };
  const stopProtocol = host.protocol.subscribe(followProtocol);
  const stopQuota = hosted?.quota.subscribe(announce);

  function dispose() {
    if (isDisposed()) return;
    // Feedback waiting to go was about this protocol: it goes now, as it was
    // when last asked for, because the record may be deleted before the
    // protocol is opened again.
    const due = scheduled?.due ?? null;
    cancelScheduledFeedback();
    stopProtocol();
    stopQuota?.();
    cancel();
    lifetime.abort();
    if (due) void deliverFeedback(due);
  }

  const session: ReviewSession = {
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot,
    start,
    cancel,
    dismiss,
    dismissFailure: () => {
      if (run.status === 'failed') setRun({ status: 'idle' });
    },
    decide,
    undoFix,
    chooseWriter: (writer) => saveSettings({ writer }),
    saveOwnModel: (ownModel) => saveSettings({ ownModel }),
    setShareReviews: async (share) => {
      await initialRead;
      if (record !== null) await save({ ...record, shareReviews: share });
    },
    // Asking again while an answer is awaited waits for that one.
    refreshProviders: async () => {
      refreshing ??= refreshProviders().finally(() => {
        refreshing = null;
      });
      await refreshing;
    },
    rate,
    comment,
    dispose,
  };
  initialRead = readRecord();
  return session;
}
