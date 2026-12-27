import type { Finding } from '@codaco/protocol-builder-core/review/contract';
import type {
  StoredFinding,
  StoredReview,
  StoredReviewRecord,
} from '@codaco/protocol-builder-core/review/record';
import type {
  FeedbackOutcome,
  FindingFeedback,
} from '@codaco/protocol-builder-core/review/reviewFeedback';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { randomUUID } from '@codaco/shared-consts';

import { fixStands, ratingOf, statusOf } from './reviewFindings.ts';

/** What became of a problem, as the feedback says it. */
const outcomeOf = (
  stored: StoredFinding,
  protocol: CurrentProtocol,
): FeedbackOutcome => {
  if (fixStands(stored, protocol)) {
    return stored.edited === true ? 'fixed_edited' : 'fixed';
  }
  // Fixed without the app's fix standing in the protocol: the researcher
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

export type DueFeedback = {
  protocolId: string;
  review: StoredReview;
  /** What the review's submission ids are made from (see `ReviewFeedbackSubject`). */
  submissionKey: string;
  /** The review's `feedbackId`, made here for a review saved without one. */
  feedbackId: string;
  /** The problems whose feedback differs from what was last sent. */
  findings: { finding: Finding; feedback: FindingFeedback }[];
  /** The comment, when it differs from what was last sent. */
  comment: string | null;
};

/**
 * The feedback due on the review of `record`, or null when none is: only what
 * differs from what was last sent.
 */
export const dueFeedback = (
  protocol: CurrentProtocol,
  record: StoredReviewRecord,
): DueFeedback | null => {
  const { review } = record;
  if (review === null) return null;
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
