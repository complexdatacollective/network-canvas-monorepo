import {
  effectiveQuota,
  REVIEW_PROVIDERS,
  type ReviewQuota,
} from '@codaco/protocol-builder-core/review/contract';
import type {
  EditorReview,
  EditorReviewStorage,
} from '@codaco/protocol-builder/host/editorHost';
import type {
  FeedbackSendOutcome,
  HostedReviewService,
  ReviewFeedbackService,
} from '@codaco/protocol-builder/review/reviewServices';
import {
  REVIEW_LIMITS,
  REVIEW_PROVIDER_NAMES,
} from '@codaco/protocol-review-worker/contract';
import {
  getReviewInstallationId,
  readStoredOwnModel,
  readStoredProvider,
  readStoredQuota,
  writeStoredOwnModel,
  writeStoredProvider,
  writeStoredQuota,
} from '~/protocolReview/browserState';
import {
  sendFindingFeedback,
  sendReviewComment,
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

/** The service counts the reviews of the last hour. */
const QUOTA_WINDOW_MS = 60 * 60 * 1000;

const storage: EditorReviewStorage = {
  read: readReviewRecord,
  write: writeReviewRecord,
  clearCount: getReviewClearEpoch,
  readSettings: () => ({
    writer: readStoredProvider(),
    ownModel: readStoredOwnModel(),
  }),
  writeSettings: ({ writer, ownModel }) => {
    writeStoredProvider(writer);
    if (ownModel !== null) writeStoredOwnModel(ownModel);
  },
};

let quota: ReviewQuota | null = null;
const quotaListeners = new Set<() => void>();

const showQuota = (next: ReviewQuota | null) => {
  quota = next;
  for (const listener of Array.from(quotaListeners)) listener();
};
const saveQuota = (next: ReviewQuota) => {
  writeStoredQuota(next);
  showQuota(next);
};

/**
 * Counts a review that was stopped against the displayed quota. The service
 * keeps counting a review it admitted, but one stopped before the service
 * answered may never have been counted there, so this can show one fewer left
 * than there are until the service next states the quota.
 */
const countStoppedReview = () => {
  const now = Date.now();
  // With nothing saved yet, the window is a full one at the service's limit.
  // A count that starts a window needs that window's end, or the next read
  // would replenish it straight away.
  const known = effectiveQuota(readStoredQuota(), now) ?? {
    limit: REVIEW_LIMITS.perInstallationPerHour,
    remaining: REVIEW_LIMITS.perInstallationPerHour,
    resetsAt: new Date(now).toISOString(),
  };
  saveQuota({
    ...known,
    remaining: Math.max(0, known.remaining - 1),
    resetsAt:
      Date.parse(known.resetsAt) <= now
        ? new Date(now + QUOTA_WINDOW_MS).toISOString()
        : known.resetsAt,
  });
};

const hosted: HostedReviewService = {
  providers: REVIEW_PROVIDERS,
  providerNames: REVIEW_PROVIDER_NAMES,
  reviewsPerHour: REVIEW_LIMITS.perInstallationPerHour,
  sharedReviewRetentionDays: REVIEW_LIMITS.sharedReviewRetentionDays,
  request: async ({ onProgress, ...request }, signal) => {
    const clears = getReviewClearEpoch();
    signal.addEventListener('abort', countStoppedReview, { once: true });
    const outcome = await requestReview({
      request: { installationId: getReviewInstallationId(), ...request },
      signal,
      onProgress,
    });
    signal.removeEventListener('abort', countStoppedReview);
    // Clear all removes the quota too, and a review that ran then must not
    // write it again.
    if (signal.aborted || getReviewClearEpoch() !== clears) return outcome;
    if (outcome.kind === 'result') saveQuota(outcome.result.quota);
    if (outcome.kind === 'error' && outcome.code === 'hourly_limit') {
      saveQuota({
        limit: quota?.limit ?? REVIEW_LIMITS.perInstallationPerHour,
        remaining: 0,
        resetsAt:
          outcome.retryAt ??
          new Date(Date.now() + QUOTA_WINDOW_MS).toISOString(),
      });
    }
    return outcome;
  },
  providerStatus: (signal) => requestProviderStatus({ signal }),
  quota: {
    // Another tab may have asked for a review since a protocol was last opened
    // here, so each new listener starts from what the browser has stored.
    subscribe: (listener) => {
      showQuota(readStoredQuota());
      quotaListeners.add(listener);
      return () => {
        quotaListeners.delete(listener);
      };
    },
    getSnapshot: () => quota,
  },
};

const outcomeOf = async (
  sending: Promise<unknown>,
): Promise<FeedbackSendOutcome> => {
  try {
    await sending;
    return 'sent';
  } catch {
    return 'failed';
  }
};

const feedback: ReviewFeedbackService = {
  sendFinding: (input) => outcomeOf(sendFindingFeedback(input)),
  sendComment: (input) => outcomeOf(sendReviewComment(input)),
};

/** How Architect stores reviews, asks its service for them and sends feedback. */
export const protocolReview: EditorReview = { storage, hosted, feedback };
