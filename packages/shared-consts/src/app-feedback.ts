/**
 * `workers/community-feedback`, which posts the feedback written in Architect
 * and Interviewer anonymously on the community forum.
 */
export const COMMUNITY_FEEDBACK_URL = 'https://feedback.networkcanvas.com';

/** The most characters that the feedback may run to, counted as markdown. */
export const APP_FEEDBACK_MAX_LENGTH = 5000;

export type AnonymousFeedback = {
  title: string;
  /** What the person wrote, as markdown. */
  body: string;
};

/**
 * The forum refused the post, with its reasons (for example, a title that is
 * too short). The person can change what they wrote and try again.
 */
export class FeedbackRejectedError extends Error {
  readonly reasons: readonly string[];

  constructor(reasons: readonly string[]) {
    super('The community forum refused the feedback.');
    this.name = 'FeedbackRejectedError';
    this.reasons = reasons;
  }
}

const reasonsFrom = (value: unknown): string[] => {
  if (typeof value !== 'object' || value === null) return [];
  if (!('errors' in value) || !Array.isArray(value.errors)) return [];
  return value.errors.filter(
    (reason): reason is string => typeof reason === 'string',
  );
};

/**
 * Posts feedback as a new topic on the community forum, under the forum's
 * anonymous account. It rejects unless the post was made, with a
 * `FeedbackRejectedError` when the forum refused what was written.
 */
export async function postAnonymousFeedback(
  feedback: AnonymousFeedback,
): Promise<void> {
  const response = await fetch(COMMUNITY_FEEDBACK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(feedback),
  });
  if (response.ok) return;
  if (response.status === 422) {
    const answer: unknown = await response.json().catch(() => null);
    throw new FeedbackRejectedError(reasonsFrom(answer));
  }
  throw new Error(`The feedback service answered HTTP ${response.status}.`);
}
