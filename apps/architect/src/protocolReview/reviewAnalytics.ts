import {
  FINDING_SEVERITIES,
  type Finding,
  type FindingCategory,
  type FindingSeverity,
} from '@codaco/protocol-builder-core/review/contract';
import type {
  ReviewFailure,
  ReviewWriter,
} from '@codaco/protocol-builder-core/review/ownModel';
import type { FindingDecision } from '@codaco/protocol-builder-core/review/record';
import type {
  FeedbackRating,
  FeedbackReason,
  FindingFeedback,
} from '@codaco/protocol-builder-core/review/reviewFeedback';
import { posthog, sendFeedbackEvent } from '~/analytics';

/**
 * The protocol review's analytics events. Each payload is built here from
 * fixed codes, numbers and booleans only: nothing from the protocol, the
 * findings' text or the study details, and no ids, may be sent. The types
 * below are what make that so; keep every property one of them. A review
 * written by the researcher's own model says only that it was (`own`): never
 * the endpoint's address, the model's name or the key. The feedback surveys
 * at the end are the one exception, and say what they carry.
 */

type CompletedPayload = {
  finding_count: number;
  serious_count: number;
  worth_fixing_count: number;
  suggestion_count: number;
  duration_ms: number;
};

export const completedPayload = (
  findings: readonly Pick<Finding, 'severity'>[],
  durationMs: number,
): CompletedPayload => {
  const count = (severity: FindingSeverity) =>
    findings.filter((finding) => finding.severity === severity).length;
  const [serious, worthFixing, suggestion] = FINDING_SEVERITIES.map(count);
  return {
    finding_count: findings.length,
    serious_count: serious ?? 0,
    worth_fixing_count: worthFixing ?? 0,
    suggestion_count: suggestion ?? 0,
    duration_ms: Math.max(0, Math.round(durationMs)),
  };
};

type DecisionPayload = {
  decision: FindingDecision;
  severity: FindingSeverity;
  category: FindingCategory;
};

export const decisionPayload = (
  decision: FindingDecision,
  finding: Pick<Finding, 'severity' | 'category'>,
): DecisionPayload => ({
  decision,
  severity: finding.severity,
  category: finding.category,
});

type StartedPayload = { share: boolean; provider: ReviewWriter };

export const captureReviewStarted = (payload: StartedPayload) => {
  posthog.capture('protocol_review_started', payload);
};

export const captureReviewCompleted = (
  payload: CompletedPayload,
  provider: ReviewWriter,
) => {
  posthog.capture('protocol_review_completed', { ...payload, provider });
};

export const captureReviewFailed = ({ code, provider }: ReviewFailure) => {
  posthog.capture('protocol_review_failed', { error_code: code, provider });
};

export const captureReviewDecision = (payload: DecisionPayload) => {
  posthog.capture('protocol_review_decision', payload);
};

/**
 * Feedback goes to two PostHog surveys of type API, which Architect answers
 * with its own controls. Unlike the events above, these carry the review's id
 * (only for a review that was shared, so it matches the copy the service
 * keeps), each problem's id within it, and whatever the researcher writes;
 * never the review's own text. They are sent as anonymous events
 * (`sendFeedbackEvent`), so they point at the review and its problems but not
 * at this installation or its other events. The ids are the surveys' and
 * their questions' in PostHog; each answer is sent as the English choice text
 * the survey holds, so the two must change together.
 */
const PROBLEM_SURVEY = {
  id: '01a1f560-e7a6-0000-197a-8a38fee548d1',
  ratingQuestion: '666eab72-38ca-41d0-96f1-e8a5160624c7',
  reasonQuestion: '14e70b7d-7f2f-42b0-a4da-d51a2617fca6',
};

const REVIEW_SURVEY = {
  id: '01a1f560-e8cb-0000-f278-9ef6ad9f3bb7',
  commentQuestion: 'd1404b0d-14be-4a2f-befe-577bd0afedee',
};

const RATING_CHOICES: Record<FeedbackRating, string> = {
  useful: 'Useful',
  not_useful: 'Not useful',
};

const REASON_CHOICES: Record<FeedbackReason, string> = {
  wrong: 'It is wrong about my protocol',
  not_relevant: 'It does not matter for my study',
  fix_would_not_work: 'The suggested fix would not work',
};

/** The review a survey response is about. */
type SurveySubject = {
  reviewId: string;
  /**
   * What the review's submission ids are made from: its id when it was
   * shared, and otherwise its random `feedbackId`, so that an unshared
   * review's responses carry nothing that matches the review request.
   */
  submissionKey: string;
  shared: boolean;
  provider: ReviewWriter | undefined;
};

type SurveyResponse = {
  surveyId: string;
  /** Sending the same one again replaces the response sent before. */
  submissionId: string;
  subject: SurveySubject;
  /**
   * By question id. A null answer is sent as an empty one: PostHog shows the
   * latest answer each question was given under a submission id, so leaving
   * it out would keep an earlier one that has since been taken back.
   */
  answers: Record<string, string | null>;
  completed: boolean;
  properties?: Record<string, string>;
};

const sendSurveyResponse = ({
  surveyId,
  submissionId,
  subject: { reviewId, shared, provider },
  answers,
  completed,
  properties,
}: SurveyResponse) =>
  sendFeedbackEvent('survey sent', {
    $survey_id: surveyId,
    $survey_submission_id: submissionId,
    $survey_completed: completed,
    ...Object.fromEntries(
      Object.entries(answers).map(([question, answer]) => [
        `$survey_response_${question}`,
        answer ?? '',
      ]),
    ),
    ...(shared && { review_id: reviewId }),
    ...properties,
    shared,
    provider,
  });

type FindingFeedbackPayload = SurveySubject & {
  finding: Pick<Finding, 'id' | 'severity' | 'category'>;
  feedback: FindingFeedback;
};

/**
 * One problem of a review: what became of it, and the rating when there is
 * one. Sent again under the same submission whenever it changes, so
 * PostHog holds one response per problem; one without a rating is an
 * incomplete response. Rejects unless the relay accepts it.
 */
export const sendFindingFeedback = ({
  finding,
  feedback: { outcome, rating, reason },
  ...subject
}: FindingFeedbackPayload) =>
  sendSurveyResponse({
    surveyId: PROBLEM_SURVEY.id,
    submissionId: `${subject.submissionKey}:${finding.id}`,
    subject,
    answers: {
      [PROBLEM_SURVEY.ratingQuestion]: rating && RATING_CHOICES[rating],
      [PROBLEM_SURVEY.reasonQuestion]: reason && REASON_CHOICES[reason],
    },
    completed: rating !== null,
    properties: {
      finding_id: finding.id,
      outcome,
      severity: finding.severity,
      category: finding.category,
    },
  });

type ReviewCommentPayload = SurveySubject & { comment: string };

/**
 * What the researcher wrote about a review, shared or not. An empty comment
 * takes back the one sent before: it is sent as an empty answer, which
 * PostHog shows in place of the earlier one.
 */
export const sendReviewComment = ({
  comment,
  ...subject
}: ReviewCommentPayload) =>
  sendSurveyResponse({
    surveyId: REVIEW_SURVEY.id,
    submissionId: subject.submissionKey,
    subject,
    answers: { [REVIEW_SURVEY.commentQuestion]: comment || null },
    completed: comment !== '',
  });
