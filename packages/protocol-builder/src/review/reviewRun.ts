import {
  effectiveQuota,
  REVIEW_PROVIDERS,
  type ReviewProvider,
  type ReviewQuota,
} from '@codaco/protocol-builder-core/review/contract';
import {
  OWN_MODEL,
  type OwnModelSettings,
  type ReviewFailure,
  type ReviewWriter,
} from '@codaco/protocol-builder-core/review/ownModel';
import type { StudyContext } from '@codaco/shared-consts';

export type RunningReview = {
  status: 'running';
  /** Epoch milliseconds. */
  startedAt: number;
  /** Characters of the model's answer received so far. */
  received: number;
  /** Characters of the summary of the model's thinking received so far. */
  thinking: number;
  /** Who is writing it. */
  provider: ReviewWriter;
};

export type ReviewRun =
  | { status: 'idle' }
  | RunningReview
  | ({ status: 'failed' } & ReviewFailure);

const WRITING_STARTS_AT = 0.45;

/**
 * How far a running review has got, from 0.05 to 0.95. An estimate from the
 * characters received, by design: it only ever increases, and never reaches
 * the end before the answer does. The model thinks first and then
 * writes: its thinking fills the bar up to `WRITING_STARTS_AT` and its answer
 * the rest, so the bar moves from the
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

/** Until the researcher chooses, and for reviews saved before there was a choice. */
export const DEFAULT_REVIEW_PROVIDER: ReviewProvider = REVIEW_PROVIDERS[0];

/** The providers that the service last said have no budget left, and when it starts again, if it said. */
export type SpentProviders = Readonly<
  Partial<Record<ReviewProvider, { retryAt: string | null }>>
>;

type ReviewServiceState = Readonly<{
  /** Empty when the host has no service of its own. */
  providers: readonly ReviewProvider[];
  spent: SpentProviders;
  run: ReviewRun;
}>;

/** A provider, and whether a review can be asked of it now. */
export type ReviewProviderChoice = {
  provider: ReviewProvider;
  available: boolean;
  /** Epoch milliseconds its budget starts again, when the service said. */
  retryAt: number | null;
};

export const isBudgetCode = (code: ReviewFailure['code']) =>
  code === 'daily_limit' || code === 'monthly_limit';

/**
 * Every provider of the host's service at `now`, in its order. A provider is
 * unavailable while its budget is spent: the service said so when asked, or
 * refused a review for it. Either lasts until the time that the service gave, or, with no
 * time, until the service is asked again or the refusal is dismissed. The
 * refusal counts by itself because the service answers "has room" for the smallest
 * review, and a large protocol can be refused while a small one would run.
 */
export const reviewProviderChoices = (
  { providers, spent, run }: ReviewServiceState,
  now: number,
): ReviewProviderChoice[] =>
  providers.map((provider) => {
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
  | {
      provider: typeof OWN_MODEL;
      /** Null while the browser keeps no complete settings for it. */
      settings: OwnModelSettings | null;
    };

/**
 * Where a review started now would be sent: to the researcher's choice, or
 * to the first provider with budget left while the chosen one has none. The
 * choice itself is kept, and is used again once its budget starts again.
 *
 * The researcher's own model is asked only while it is the choice and this
 * browser keeps its settings (`ownModel`), or while the host has no service.
 * It is never fallen back to: a review goes to the researcher's endpoint only
 * when they chose that.
 */
const reviewTargetFor = (
  chosen: ReviewWriter,
  choices: readonly ReviewProviderChoice[],
  ownModel: OwnModelSettings | null,
): ReviewTarget => {
  if (choices.length === 0) return { provider: OWN_MODEL, settings: ownModel };
  if (chosen !== OWN_MODEL) {
    return { provider: serviceProviderFor(chosen, choices) };
  }
  return ownModel === null
    ? { provider: serviceProviderFor(DEFAULT_REVIEW_PROVIDER, choices) }
    : { provider: OWN_MODEL, settings: ownModel };
};

type ReviewStartState = ReviewServiceState &
  Readonly<{
    /** Whether the protocol has the review turned on. */
    enabled: boolean;
    studyContext: StudyContext | undefined;
    writer: ReviewWriter;
    ownModel: OwnModelSettings | null;
    /** As the service last reported it. */
    quota: ReviewQuota | null;
  }>;

/** Where a review started at `now` would be sent. */
export const currentReviewTarget = (
  state: ReviewStartState,
  now: number,
): ReviewTarget =>
  reviewTargetFor(
    state.writer,
    reviewProviderChoices(state, now),
    state.ownModel,
  );

export type ReviewStartBlock =
  | { code: 'experiment_off' }
  | { code: 'missing_study_context' }
  /** The host has no service, and the researcher has not described their own model. */
  | { code: 'missing_own_model' }
  | { code: 'running' }
  /** Every provider's budget is spent. */
  | { code: 'budget_spent' }
  | { code: 'hourly_limit'; resetsAt: string };

/**
 * Why a new review cannot start now, or null when it can. Being offline is not
 * covered: the UI follows that itself.
 */
export const reviewStartBlock = (
  state: ReviewStartState,
  now: number,
): ReviewStartBlock | null => {
  if (!state.enabled) return { code: 'experiment_off' };
  if (state.run.status === 'running') return { code: 'running' };
  // The budgets and the hourly limit are the service's. A review written by
  // the researcher's own model never reaches the service, so neither applies.
  const target = currentReviewTarget(state, now);
  if (target.provider !== OWN_MODEL) {
    const choices = reviewProviderChoices(state, now);
    if (!choices.some((choice) => choice.available)) {
      return { code: 'budget_spent' };
    }
    const quota = effectiveQuota(state.quota, now);
    if (quota && quota.remaining <= 0) {
      return { code: 'hourly_limit', resetsAt: quota.resetsAt };
    }
  }
  // Last, because the researcher lifts these two in the dialog that every
  // review is asked for through: the blocks above stop that dialog from
  // opening, and these do not.
  if (state.studyContext === undefined) {
    return { code: 'missing_study_context' };
  }
  if (target.provider === OWN_MODEL && target.settings === null) {
    return { code: 'missing_own_model' };
  }
  return null;
};
