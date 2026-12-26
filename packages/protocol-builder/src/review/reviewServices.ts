import type {
  Finding,
  ProviderAvailability,
  ReviewErrorCode,
  ReviewProvider,
  ReviewQuota,
  ReviewResult,
} from '@codaco/protocol-builder-core/review/contract';
import type {
  OwnModelSettings,
  ReviewWriter,
} from '@codaco/protocol-builder-core/review/ownModel';
import type { FindingFeedback } from '@codaco/protocol-builder-core/review/reviewFeedback';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import type { StudyContext } from '@codaco/shared-consts';

import type { Readable } from '../host/editorHost.ts';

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
