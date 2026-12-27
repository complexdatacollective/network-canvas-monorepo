import type { Finding, FixOperation } from './contract.ts';
import type { ReviewWriter } from './ownModel.ts';
import type {
  FeedbackRating,
  FeedbackReason,
  ReviewFeedback,
} from './reviewFeedback.ts';

/**
 * A protocol's automated review and the researcher's choices about it, as the
 * host keeps them beside the protocol and never in the protocol file.
 */

/**
 * An operation as Architect keeps it.
 *
 * `keyIndex` is used only by the inverse of a removed object key: where the
 * key stood, so that undoing puts it back in its place rather than last
 * (codebook variables are shown in key order).
 *
 * `moves` marks the two halves of a move (`markMoves`): a `remove` of a
 * member with an id, and the later `insert` that puts that same member back
 * into the same array somewhere else. The insert's `value` is then only the
 * copy the review was written with. What is put back is the member as the
 * remove took it out of the protocol being edited, so a move never rewrites
 * what the member holds, whatever has changed in it since the review.
 */
export type StoredOperation = FixOperation & {
  keyIndex?: number;
  moves?: true;
};

/**
 * What the document held at an operation's target just before it applied: for
 * `set`, whether the key was there and its value; for `remove`, the value it
 * removed. An `insert` that applies has already shown that its array and anchor
 * exist and that its id is free, so it records nothing more, unless it is placed
 * by position before a member that has no id: that member is the anchor, and
 * what it held is recorded (`anchor`), since an index names no member. The
 * `remove` half of a move (`move`) records nothing: what the member holds goes with it, so a
 * move fits whatever that is.
 */
export type TargetSnapshot =
  | { op: 'set'; present: boolean; value: unknown }
  | { op: 'remove'; value: unknown }
  | { op: 'insert'; anchor?: unknown }
  | { op: 'move' };

/** What one place in a document holds: a value, or nothing. */
export type PlaceState = { present: boolean; value: unknown };

/**
 * What one place in the protocol held just after a fix was applied: the
 * value at `path`, or its absence. Together they are everything the fix
 * wrote, normalisation included (see `editProtocol`).
 *
 * `was` is what the same place held just before the fix. Absent from
 * snapshots taken before it was recorded.
 */
export type ValueSnapshot = PlaceState & {
  path: string;
  was?: PlaceState;
};

/**
 * Where a fix left a member of an array that it moved past others: the
 * members it went past, by id, as those that now stand `before` it and
 * `after` it. A member's value does not say where it stands, so a move is
 * written in the order alone and is recorded here. Members the move did not
 * pass are left out: where they stand says nothing about it.
 */
export type PlacementSnapshot = {
  path: string;
  before: string[];
  after: string[];
};

export type WrittenSnapshot = ValueSnapshot | PlacementSnapshot;

/** What the researcher chose for one finding. */
export const FINDING_DECISIONS = [
  'undecided',
  'fix',
  'mine',
  'done',
  'dismissed',
] as const;

export type FindingDecision = (typeof FINDING_DECISIONS)[number];

export type StoredFinding = {
  /** As the service wrote it (its `fix.operations` unchanged). */
  finding: Finding;
  /** The edits Architect applies: the fix's, in the protocol's terms (`normalizeOperations`). */
  operations: StoredOperation[];
  /** What the reviewed protocol held at each target; null when the edits never applied to it. */
  targets: TargetSnapshot[] | null;
  /**
   * What the fix would leave in every place it writes (`recordFix`): how a
   * fix nobody applied is recognised as already made. Absent from records
   * written before it existed, which read as null.
   */
  expected?: WrittenSnapshot[] | null;
  decision: FindingDecision;
  /** The edits that take an applied fix back out; null until it is applied. */
  inverse: StoredOperation[] | null;
  /**
   * Everything the applied fix wrote, as it left it and as it was before;
   * null until it is applied. The fix may be undone only while all of it is
   * still exactly so (`writtenHolds`), and counts as made until it is taken
   * back out (`writtenStands`). Absent from records written before it
   * existed, which read as null.
   */
  written?: WrittenSnapshot[] | null;
  /**
   * Whether the applied fix has been seen taken back out: the protocol was
   * seen with a place the fix wrote as it was before the fix (the app's Undo
   * does that). What the protocol holds afterwards is then the researcher's
   * own, not an adjustment of the fix, however it compares with what the fix
   * wrote. Cleared when the protocol is seen holding exactly what the fix
   * wrote again (the app's Redo).
   */
  takenOut?: boolean;
  /**
   * Whether the researcher changed the fix's text or numbers before it was
   * applied. Meaningful while the fix is applied.
   */
  edited?: boolean;
  /**
   * Whether the researcher found the problem useful, and why not when they
   * said; absent or null until they rate it.
   */
  rating?: FindingRating | null;
};

export type FindingRating = {
  rating: FeedbackRating;
  /** Only with `not_useful`. */
  reason: FeedbackReason | null;
};

export type StoredReview = {
  reviewId: string;
  /** Epoch milliseconds. */
  createdAt: number;
  /** The language the findings are written in. */
  locale: string;
  /**
   * The protocol's default language when it was reviewed: the one its fixes
   * write. Absent from reviews saved before it was kept.
   */
  defaultLocale?: string;
  /**
   * Who wrote it. Absent from reviews saved before there was a choice, all
   * of which Anthropic wrote.
   */
  provider?: ReviewWriter;
  stageIds?: string[];
  findings: StoredFinding[];
  /**
   * Whether the review was sent with sharing on, so the service holds a copy
   * of it. The protocol's `shareReviews` is the choice for the next review;
   * this is what was done with this one. Only a shared review's feedback
   * carries its id, and only a shared review's unrated problems are reported.
   * Absent from reviews saved before it existed, which read as not shared.
   */
  shared?: boolean;
  /**
   * A random id for this review's feedback, made when it is saved: the survey
   * responses of a review that was not shared go under it rather than the
   * review's own id, so they cannot be matched with the review request.
   * Absent from reviews saved before it existed; one is made when needed.
   */
  feedbackId?: string;
  /** What the researcher wrote about the review as a whole, as they sent it. */
  comment?: string;
  /**
   * The feedback last sent to PostHog. Absent until some has been sent. Each
   * problem, and the comment, is sent again whenever it differs from this.
   */
  feedbackSent?: ReviewFeedback;
};

export type StoredReviewRecord = {
  protocolId: string;
  /**
   * Whether reviews are shared with the Network Canvas team; null until the
   * researcher has chosen. Nothing is shared on a choice that was not made.
   */
  shareReviews: boolean | null;
  review: StoredReview | null;
};

export const emptyReviewRecord = (protocolId: string): StoredReviewRecord => ({
  protocolId,
  shareReviews: null,
  review: null,
});
