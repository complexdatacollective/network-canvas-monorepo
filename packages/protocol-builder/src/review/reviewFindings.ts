import type {
  FindingCategory,
  FindingSeverity,
} from '@codaco/protocol-builder-core/review/contract';
import {
  applyOperations,
  fixFits,
  fixInEffect,
  writtenHolds,
  writtenStands,
} from '@codaco/protocol-builder-core/review/fixEngine';
import {
  fixStaysInBounds,
  protocolAsReviewed,
} from '@codaco/protocol-builder-core/review/protocolFix';
import type {
  FindingDecision,
  StoredFinding,
  StoredReview,
} from '@codaco/protocol-builder-core/review/record';
import type {
  FeedbackRating,
  FeedbackReason,
  FindingFeedback,
} from '@codaco/protocol-builder-core/review/reviewFeedback';
import { currentStageReferences } from '@codaco/protocol-builder-core/review/stageReferences';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import {
  describeFixTextEdits,
  type FindingLocation,
  type FixPlace,
  type FixTextEdit,
  placeholdersReplaceable,
  resolveFindingLocation,
  resolveFixPlace,
} from './describeFix.ts';

/**
 * Whether applying a finding's edits (`fix`) or its inverse (`undo`) to
 * `protocol` leaves a valid protocol. Kept per finding against the exact
 * protocol object checked: a check for any other protocol is not an answer.
 */
export type FixCheck = {
  protocol: CurrentProtocol;
  kind: 'fix' | 'undo';
  valid: boolean;
};

/** By finding id. */
export type FixChecks = Readonly<Record<string, FixCheck>>;

/**
 * `mine` is a problem the researcher chose to fix themselves, and `done` one
 * they have since said they fixed. `fixed` is a fix that the app made.
 */
export type FindingDisplayStatus =
  | 'undecided'
  | 'fixed'
  | 'mine'
  | 'done'
  | 'dismissed';

/**
 * Whether "Fix for me" can be offered:
 * - `available`: the edits fit the protocol as it stands and leave it valid;
 * - `checking`: they fit, and whether the result is valid is being worked
 *   out;
 * - `changed`: the researcher has changed a place the fix edits since the
 *   review;
 * - `invalid`: the edits do not apply, or leave the protocol invalid;
 * - `none`: the finding came with no edits.
 */
type FixAvailability =
  | 'available'
  | 'checking'
  | 'changed'
  | 'invalid'
  | 'none';

export type ReviewFindingView = {
  id: string;
  severity: FindingSeverity;
  category: FindingCategory;
  title: string;
  explanation: string;
  fixSummary: string;
  /** The service's own description of each change, for reading before agreeing. */
  fixChanges: string[];
  /** Each text the fix rewrites, now and after. */
  textEdits: FixTextEdit[];
  decision: FindingDecision;
  /** `fixed` while a fix that was applied stands, or the protocol already is as the fix would leave it. */
  status: FindingDisplayStatus;
  /** Meaningful while the status is not `fixed`. */
  availability: FixAvailability;
  /** Whether Fix for me is offered: undecided or mine, and available. */
  canFix: boolean;
  /** Whether the per-finding Undo is offered (fixed, everything the fix wrote is untouched, and the inverse applies cleanly to a valid protocol). */
  canUndo: boolean;
  /** Whether Undo dismiss is offered: it was dismissed. */
  canRestore: boolean;
  location: FindingLocation;
  /** Where the researcher would make the fix themselves (`resolveFixPlace`). */
  fixPlace: FixPlace;
  /** Whether the researcher rated the problem useful; null until they do. */
  rating: FeedbackRating | null;
  /** Why it was not useful, when they said. */
  ratingReason: FeedbackReason | null;
};

/** Whether an applied fix is still exactly as it was left: what Undo needs. */
export const fixHolds = (stored: StoredFinding, protocol: CurrentProtocol) =>
  stored.decision === 'fix' &&
  !!stored.written &&
  writtenHolds(protocolAsReviewed(protocol), stored.written);

const UNRATED: Pick<FindingFeedback, 'rating' | 'reason'> = {
  rating: null,
  reason: null,
};

/** How the researcher rated a problem; both null until they do. */
export const ratingOf = (stored: StoredFinding) => stored.rating ?? UNRATED;

/**
 * Whether an applied fix is still made: exactly as it was left, or adjusted
 * since without having been taken back out in between (`noteFixesTakenOut`).
 */
export const fixStands = (stored: StoredFinding, protocol: CurrentProtocol) =>
  stored.decision === 'fix' &&
  !!stored.written &&
  (writtenHolds(protocolAsReviewed(protocol), stored.written) ||
    (stored.takenOut !== true &&
      writtenStands(protocolAsReviewed(protocol), stored.written)));

export const statusOf = (
  stored: StoredFinding,
  protocol: CurrentProtocol,
): FindingDisplayStatus => {
  // A fix shows as fixed from when it is applied until it is taken back out
  // (the app's own Undo, or the researcher putting back what was there), and
  // whenever the protocol already is as the fix would leave it. Going on to
  // edit what a fix wrote does not take it back out: it stays fixed, and
  // only its own Undo goes (`fixHolds`).
  if (stored.decision === 'dismissed' || stored.decision === 'done') {
    return stored.decision;
  }
  if (fixStands(stored, protocol)) return 'fixed';
  if (
    stored.targets !== null &&
    fixInEffect(
      protocolAsReviewed(protocol),
      stored.operations,
      stored.expected ?? null,
    )
  ) {
    return 'fixed';
  }
  return stored.decision === 'fix' ? 'undecided' : stored.decision;
};

export const checkResult = (
  checks: FixChecks,
  findingId: string,
  protocol: CurrentProtocol,
  kind: FixCheck['kind'],
): boolean | null => {
  const check = checks[findingId];
  return check?.protocol === protocol && check.kind === kind
    ? check.valid
    : null;
};

export const availabilityOf = (
  stored: StoredFinding,
  protocol: CurrentProtocol,
  checks: FixChecks,
): FixAvailability => {
  if (stored.operations.length === 0) return 'none';
  if (stored.targets === null) return 'invalid';
  if (!fixStaysInBounds(stored.operations)) return 'invalid';
  if (!placeholdersReplaceable(protocol, stored.operations)) return 'invalid';
  if (
    !fixFits(protocolAsReviewed(protocol), stored.operations, stored.targets)
  ) {
    return 'changed';
  }
  const valid = checkResult(checks, stored.finding.id, protocol, 'fix');
  if (valid === null) return 'checking';
  return valid ? 'available' : 'invalid';
};

const undoApplies = (stored: StoredFinding, protocol: CurrentProtocol) =>
  fixHolds(stored, protocol) &&
  stored.inverse !== null &&
  applyOperations(protocolAsReviewed(protocol), stored.inverse).ok;

/**
 * Every finding of a review of `protocol`, as the screen shows it, in the
 * service's order (most serious first). Validation is the one costly part and
 * is not done here: `checks` has its answers so far. `numbersStages` is that of
 * the host.
 */
export const describeFindings = (
  protocol: CurrentProtocol,
  review: StoredReview,
  checks: FixChecks,
  numbersStages: boolean,
): ReviewFindingView[] => {
  const { stageIds } = review;
  const current = (text: string) =>
    currentStageReferences(text, stageIds, protocol, numbersStages);
  const reviewed = protocolAsReviewed(protocol);
  return review.findings.map((stored) => {
    const { finding } = stored;
    const location = resolveFindingLocation(reviewed, finding);
    const status = statusOf(stored, protocol);
    const availability =
      status === 'fixed' ? 'none' : availabilityOf(stored, protocol, checks);
    return {
      id: finding.id,
      severity: finding.severity,
      category: finding.category,
      title: current(finding.title),
      explanation: current(finding.explanation),
      fixSummary: current(finding.fix.summary),
      fixChanges: finding.fix.changes.map(current),
      textEdits: describeFixTextEdits(
        protocolAsReviewed(protocol),
        stored.operations,
      ),
      decision: stored.decision,
      status,
      availability,
      canFix:
        (status === 'undecided' || status === 'mine') &&
        availability === 'available',
      canUndo:
        status === 'fixed' &&
        undoApplies(stored, protocol) &&
        checkResult(checks, finding.id, protocol, 'undo') === true,
      canRestore: status === 'dismissed',
      location,
      fixPlace: resolveFixPlace(reviewed, stored.operations, location),
      rating: ratingOf(stored).rating,
      ratingReason: ratingOf(stored).reason,
    };
  });
};

export type ReviewFindingCounts = Record<FindingDisplayStatus, number> & {
  total: number;
};

export const countFindings = (
  findings: readonly ReviewFindingView[],
): ReviewFindingCounts => {
  const counts: ReviewFindingCounts = {
    total: findings.length,
    undecided: 0,
    fixed: 0,
    mine: 0,
    done: 0,
    dismissed: 0,
  };
  for (const finding of findings) counts[finding.status] += 1;
  return counts;
};
