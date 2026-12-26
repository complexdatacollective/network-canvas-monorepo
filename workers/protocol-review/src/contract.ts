import { z } from 'zod';

import {
  ProviderAvailabilitySchema,
  REVIEW_ERROR_CODES,
  type ReviewProvider,
  ReviewResultSchema,
} from '@codaco/protocol-builder-core/review/contract';

/**
 * The wire contract between Architect and the protocol review service.
 *
 * Architect sends a protocol and the researcher's study details; the service
 * asks a language model to review them and streams back a list of problems,
 * each with a fix written as edits to the protocol. This module defines how
 * the service is reached, its limits and what it streams. The request and the
 * review itself are defined in `@codaco/protocol-builder-core/review/contract`,
 * because a review by the researcher's own model has the same shape.
 *
 * Kept free of Worker-only and browser-only APIs so both sides can load it.
 */

/** Where the deployed service answers. */
export const PROTOCOL_REVIEW_SERVICE_URL =
  'https://protocol-review.networkcanvas.com';

/** `POST` a `ReviewRequest`, receive a stream of `ReviewEvent`s. */
export const REVIEW_PATH = '/review';

/** `GET` which providers can run a review now: a `ProviderStatus`. */
export const PROVIDERS_PATH = '/providers';

/**
 * What each provider and its model are called, for the choice Architect
 * shows. They are names, and are not translated. The model the service really
 * calls is `PROVIDER_MODELS` in `constants.ts`; a test keeps the two in step.
 */
export const REVIEW_PROVIDER_NAMES = {
  anthropic: { company: 'Anthropic', model: 'Claude Opus 5.5' },
  openai: { company: 'OpenAI', model: 'GPT-6.1 Sol' },
} as const satisfies Record<ReviewProvider, { company: string; model: string }>;

/**
 * The only origins the service answers. A browser cannot forge `Origin`, so
 * this stops any other website from spending the service's budget; it does
 * not stop a script that sets the header itself, which the limits below and
 * the daily and monthly spending ceilings are for.
 */
export const ALLOWED_ORIGINS = [
  'https://architect.networkcanvas.com',
  'https://architect.networkcanvas.dev',
] as const;

/**
 * Also answered: Netlify's preview of a pull request to Architect, so a
 * change to the review can be tried against the deployed service before it
 * merges. The number is the pull request's.
 */
export const PREVIEW_ORIGIN_PATTERN =
  /^https:\/\/deploy-preview-[1-9]\d*--architect-dev\.netlify\.app$/u;

/**
 * Limits, fixed here rather than configured, so that the service and the app
 * that explains them to the researcher cannot disagree.
 */
export const REVIEW_LIMITS = {
  /** Reviews one installation of Architect may start in an hour. */
  perInstallationPerHour: 5,
  /** Reviews one network address may start in an hour. */
  perAddressPerHour: 30,
  /** The largest request body the service reads, in bytes. */
  maxRequestBytes: 750_000,
  /**
   * How long a review a researcher chose to share is kept, in days. Nothing
   * is kept from a review that was not shared.
   */
  sharedReviewRetentionDays: 90,
} as const;

/** The JSON body of every response that is not a stream. */
export const ReviewErrorSchema = z.strictObject({
  error: z.enum(REVIEW_ERROR_CODES),
  /** When trying again can succeed (ISO 8601); null when nobody can say. */
  retryAt: z.iso.datetime().nullable(),
});

export type ReviewError = z.infer<typeof ReviewErrorSchema>;

/** The answer to `GET` `PROVIDERS_PATH`: every provider, in `REVIEW_PROVIDERS` order. */
export const ProviderStatusSchema = z.strictObject({
  providers: z.array(ProviderAvailabilitySchema),
});

export type ProviderStatus = z.infer<typeof ProviderStatusSchema>;

/**
 * An accepted review answers `200` with `Content-Type: text/event-stream`.
 * Each server-sent event is one `data:` line holding one of these as JSON.
 *
 * - `progress` arrives repeatedly while the model works. `thinking` is how
 *   many characters of the provider's summary of the model's thinking have
 *   arrived, and `received` how many characters of its answer; the thinking
 *   comes first, and both only grow. `thinking` stays at 0 for a provider
 *   that gives no summary, and is absent from a service older than this
 *   field.
 * - `result` arrives once, last, when the review succeeded.
 * - `error` arrives once, last, when it failed after the stream had begun.
 */
export const ReviewEventSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('progress'),
    received: z.number().int().nonnegative(),
    thinking: z.number().int().nonnegative().optional(),
  }),
  z.strictObject({ type: z.literal('result'), result: ReviewResultSchema }),
  z.strictObject({ type: z.literal('error'), error: ReviewErrorSchema }),
]);

export type ReviewEvent = z.infer<typeof ReviewEventSchema>;
