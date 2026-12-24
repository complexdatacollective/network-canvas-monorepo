/**
 * What a review of a protocol is made of. The protocol review service
 * validates the same shapes on the wire (`workers/protocol-review`), and a
 * type test in Architect keeps the two definitions equal.
 */

export type ReviewProvider = 'anthropic' | 'openai';

export type FindingSeverity = 'serious' | 'worth_fixing' | 'suggestion';

export type FindingCategory =
  | 'research_fit'
  | 'structure'
  | 'entities'
  | 'attributes_and_forms'
  | 'skip_logic'
  | 'wording'
  | 'burden';

/**
 * One edit to the protocol. `path` is a JSON Pointer from the protocol's root
 * in which a member of an array is addressed by its `id` whenever the members
 * have ids. `value` is the new content as JSON text.
 */
export type FixOperation = {
  op: 'set' | 'remove' | 'insert';
  path: string;
  value: string | null;
};

type FindingFix = {
  summary: string;
  changes: string[];
  operations: FixOperation[];
};

export type Finding = {
  /** Unique within its review. */
  id: string;
  severity: FindingSeverity;
  category: FindingCategory;
  title: string;
  explanation: string;
  stageId: string | null;
  codebookEntity: 'node' | 'edge' | 'ego' | null;
  codebookTypeId: string | null;
  fix: FindingFix;
};

/** Where an installation stands against its hourly limit. */
export type ReviewQuota = {
  limit: number;
  remaining: number;
  /** When the count starts again (ISO 8601). */
  resetsAt: string;
};

export type ReviewResult = {
  reviewId: string;
  /** Most serious first. */
  findings: Finding[];
  quota: ReviewQuota;
};

/** Why the service did not run a review. */
export type ReviewErrorCode =
  | 'forbidden_origin'
  | 'invalid_request'
  | 'too_large'
  | 'hourly_limit'
  | 'daily_limit'
  | 'monthly_limit'
  | 'service_unavailable';

/** Whether one provider can run a review now. */
export type ProviderAvailability = {
  provider: ReviewProvider;
  available: boolean;
  /** Which budget is spent; null while it is available. */
  reason: 'daily_limit' | 'monthly_limit' | null;
  /** When that budget starts again (ISO 8601); null while it is available. */
  retryAt: string | null;
};
