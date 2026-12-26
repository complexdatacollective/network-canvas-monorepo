import { z } from 'zod';

import { StudyContextSchema } from '@codaco/shared-consts';

/**
 * What a review of a protocol is asked with and what it is made of. This is
 * the one definition of these shapes: the protocol review service
 * (`workers/protocol-review`) validates and produces them, and every host and
 * the reader of an answer of the researcher's own model use them too. How the
 * service is reached, and what it streams, is in its own `src/contract.ts`.
 */

/**
 * Whose model writes the review. The researcher chooses one for each review.
 * Each has its own budget, so one running out leaves the other available.
 */
export const REVIEW_PROVIDERS = ['anthropic', 'openai'] as const;

export type ReviewProvider = (typeof REVIEW_PROVIDERS)[number];

export const ReviewRequestSchema = z.strictObject({
  /**
   * A random id Architect mints once per browser and keeps in local storage.
   * It identifies nobody; it exists so the hourly limit can be counted.
   */
  installationId: z.uuid(),
  /** The language the researcher reads Architect in; findings are written in it. */
  locale: z.string().min(2).max(35),
  /** Whether the researcher chose to share this review with the Network Canvas team. */
  share: z.boolean(),
  /** Whose model the researcher chose to write this review. */
  provider: z.enum(REVIEW_PROVIDERS),
  studyContext: StudyContextSchema,
  /**
   * The protocol as Architect holds it (schema 9 JSON). The service checks
   * only that it is an object within the size limit: deciding whether a
   * protocol is valid is Architect's job, and it sends only valid ones.
   */
  protocol: z.record(z.string(), z.unknown()),
});

export type ReviewRequest = z.infer<typeof ReviewRequestSchema>;

/** How much a problem matters, most serious first. */
export const FINDING_SEVERITIES = [
  'serious',
  'worth_fixing',
  'suggestion',
] as const;

export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];

/** What part of the design a problem is about. */
export const FINDING_CATEGORIES = [
  'research_fit',
  'structure',
  'entities',
  'attributes_and_forms',
  'skip_logic',
  'wording',
  'burden',
] as const;

export type FindingCategory = (typeof FINDING_CATEGORIES)[number];

/** The parts of the codebook that a problem can be in. */
export const CODEBOOK_ENTITIES = ['node', 'edge', 'ego', 'interview'] as const;

/**
 * One edit to the protocol. A fix is a list of these, applied in order.
 *
 * `path` is a JSON Pointer (RFC 6901: segments joined by `/`, with `~1` for a
 * `/` and `~0` for a `~` inside a segment) from the protocol's root, with one
 * extension: **a segment that addresses a member of an array is that member's
 * `id`**, not its index, whenever the members have ids (stages, prompts, form
 * fields, panels, filter rules and so on). An index is used only for arrays
 * whose members have no id.
 *
 *     /stages/3f1c…/prompts/9a2e…/text/en
 *     /codebook/node/b7d0…/variables/41cc…/options
 *
 * - `set` writes `value` at `path`, replacing what is there or adding the key.
 * - `remove` deletes the key or array member at `path`; `value` is null.
 * - `insert` adds `value` to an array as a new member. The last segment says
 *   where: `-` appends, and an existing member's id (or index) inserts before
 *   that member.
 *
 * `value` is the new content as JSON text (`"\"A sentence.\""`, `"{…}"`,
 * `"12"`), because the content of a protocol has no single type.
 */
export const FIX_OPERATION_KINDS = ['set', 'remove', 'insert'] as const;

const FixOperationSchema = z.strictObject({
  op: z.enum(FIX_OPERATION_KINDS),
  path: z.string().startsWith('/'),
  value: z.string().nullable(),
});

export type FixOperation = z.infer<typeof FixOperationSchema>;

const FindingFixSchema = z.strictObject({
  /** What the fix does and why it helps, as one or two plain sentences. */
  summary: z.string(),
  /**
   * Each change the fix makes, in words a researcher reads before agreeing to
   * it ("Stage 10 · Who knows whom: add a filter so it shows only…").
   */
  changes: z.array(z.string()),
  /**
   * The same changes as edits. Written by a language model, so Architect
   * checks them before offering to make them: a fix whose edits do not apply,
   * or that leave the protocol invalid, is shown without "Fix for me".
   */
  operations: z.array(FixOperationSchema),
});

export const FindingSchema = z.strictObject({
  /** Unique within its review. */
  id: z.string().min(1),
  severity: z.enum(FINDING_SEVERITIES),
  category: z.enum(FINDING_CATEGORIES),
  /** The problem as one sentence. */
  title: z.string().min(1),
  /** Why it matters for this study, as plain text. */
  explanation: z.string().min(1),
  /**
   * Where the problem is. A stage's id when it is about one stage; a codebook
   * entity (and its type id, for a node or edge type) when it is about the
   * data model, where `interview` is the dynamic attributes of the interview;
   * all null when it is about the protocol as a whole.
   */
  stageId: z.string().nullable(),
  codebookEntity: z.enum(CODEBOOK_ENTITIES).nullable(),
  codebookTypeId: z.string().nullable(),
  fix: FindingFixSchema,
});

export type Finding = z.infer<typeof FindingSchema>;

/** Where an installation stands against its hourly limit. */
export const ReviewQuotaSchema = z.strictObject({
  limit: z.number().int(),
  remaining: z.number().int(),
  /** When the count starts again (ISO 8601). */
  resetsAt: z.iso.datetime(),
});

export type ReviewQuota = z.infer<typeof ReviewQuotaSchema>;

/**
 * The quota as it stands at `now`: one whose `resetsAt` has passed reads as
 * full, because the service has started counting again.
 */
export const effectiveQuota = (
  quota: ReviewQuota | null,
  now: number,
): ReviewQuota | null => {
  if (quota === null) return null;
  return Date.parse(quota.resetsAt) <= now
    ? { ...quota, remaining: quota.limit }
    : quota;
};

export const ReviewResultSchema = z.strictObject({
  reviewId: z.uuid(),
  /** Most serious first. */
  findings: z.array(FindingSchema),
  quota: ReviewQuotaSchema,
});

export type ReviewResult = z.infer<typeof ReviewResultSchema>;

/**
 * Why a review did not run, as a fixed code Architect turns into words.
 *
 * | code                  | status | meaning                                                        |
 * | --------------------- | ------ | -------------------------------------------------------------- |
 * | `forbidden_origin`    | 403    | The request did not come from Architect.                       |
 * | `invalid_request`     | 400    | The body is not a `ReviewRequest`.                             |
 * | `too_large`           | 413    | The body is over `REVIEW_LIMITS.maxRequestBytes`.              |
 * | `hourly_limit`        | 429    | This installation or address has used its reviews; `retryAt`.  |
 * | `daily_limit`         | 503    | The chosen provider's budget for today is spent; `retryAt`.    |
 * | `monthly_limit`       | 503    | The chosen provider's budget for this month is spent; `retryAt`. |
 * | `service_unavailable` | 503    | The model provider failed, refused or is out of credit.        |
 *
 * A refused or failed review never counts against the hourly limit.
 */
export const REVIEW_ERROR_CODES = [
  'forbidden_origin',
  'invalid_request',
  'too_large',
  'hourly_limit',
  'daily_limit',
  'monthly_limit',
  'service_unavailable',
] as const;

export type ReviewErrorCode = (typeof REVIEW_ERROR_CODES)[number];

/** Which of a provider's budgets is spent. */
const PROVIDER_LIMIT_CODES = ['daily_limit', 'monthly_limit'] as const;

/** Whether one provider can run a review now. */
export const ProviderAvailabilitySchema = z.strictObject({
  provider: z.enum(REVIEW_PROVIDERS),
  /**
   * Whether its budget has room for a review. A large protocol can still be
   * refused when little is left; the refusal says so with the same code.
   */
  available: z.boolean(),
  /** Which budget is spent; null while it is available. */
  reason: z.enum(PROVIDER_LIMIT_CODES).nullable(),
  /** When that budget starts again (ISO 8601); null while it is available. */
  retryAt: z.iso.datetime().nullable(),
});

export type ProviderAvailability = z.infer<typeof ProviderAvailabilitySchema>;
