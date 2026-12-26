import type {
  Finding,
  ReviewResult,
} from '@codaco/protocol-builder-core/review/contract';
import type { OwnModelSettings } from '@codaco/protocol-builder-core/review/ownModel';
import { recordFix } from '@codaco/protocol-builder-core/review/protocolFix';
import type { StoredReviewRecord } from '@codaco/protocol-builder-core/review/record';
import {
  makeFinding,
  NAMES_STAGE_ID,
  op,
  WELCOME_STAGE_ID,
} from '@codaco/protocol-builder-core/testing/reviewFixtures';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import type {
  HostedReviewService,
  ReviewFeedbackService,
  ReviewRequestInput,
} from '../reviewServices.ts';

/** Settings for a model of the researcher's own, with a key to look for. */
export const OWN_MODEL_SETTINGS: OwnModelSettings = {
  address: 'http://localhost:11434/v1',
  model: 'llama',
  apiKey: 'sk-own-model',
};

/** A problem that one edit of the first stage's name fixes. */
export const TITLE_FINDING = makeFinding(
  'title',
  [op('set', `/stages/${WELCOME_STAGE_ID}/label`, 'Welcome to our study')],
  {
    title: 'The first stage has a name that says little',
    stageId: WELCOME_STAGE_ID,
  },
);

export const FINDINGS: readonly Finding[] = [
  makeFinding(
    'names',
    [op('set', `/stages/${NAMES_STAGE_ID}/label`, 'People who give advice')],
    {
      severity: 'serious',
      title: 'The name generator does not say whom to name',
      explanation:
        'The prompt asks participants to name people, but not which people. Participants may name everybody they know, or only their family.',
      stageId: NAMES_STAGE_ID,
    },
  ),
  TITLE_FINDING,
];

const RESULT: ReviewResult = {
  reviewId: '0b8f4c1e-9d0a-4a3e-8f8f-1f2e3d4c5b6a',
  findings: [TITLE_FINDING],
  quota: { limit: 5, remaining: 4, resetsAt: '2099-01-01T00:00:00.000Z' },
};

/** A service that answers every review at once, and what it was asked. */
export const hostedService = () => {
  const requests: ReviewRequestInput[] = [];
  const service: HostedReviewService = {
    providers: ['anthropic', 'openai'],
    providerNames: {
      anthropic: { company: 'Anthropic', model: 'Claude' },
      openai: { company: 'OpenAI', model: 'GPT' },
    },
    reviewsPerHour: 5,
    sharedReviewRetentionDays: 90,
    request: (input) => {
      requests.push(input);
      return Promise.resolve({ kind: 'result', result: RESULT });
    },
    providerStatus: () => Promise.resolve(null),
    quota: { subscribe: () => () => undefined, getSnapshot: () => null },
  };
  return { service, requests };
};

export const FEEDBACK: ReviewFeedbackService = {
  sendFinding: () => Promise.resolve('sent'),
  sendComment: () => Promise.resolve('sent'),
};

/** A finished review of `protocol`, as the review storage contains it. */
export const recordOf = (
  protocol: CurrentProtocol,
  findings: readonly Finding[],
): Omit<StoredReviewRecord, 'protocolId'> => ({
  shareReviews: null,
  review: {
    reviewId: RESULT.reviewId,
    createdAt: Date.parse('2026-12-01T09:00:00.000Z'),
    locale: 'en',
    defaultLocale: 'en',
    provider: 'own',
    findings: findings.map((finding) => ({
      finding,
      ...recordFix(protocol, finding.fix.operations),
      decision: 'undecided',
      inverse: null,
    })),
  },
});
