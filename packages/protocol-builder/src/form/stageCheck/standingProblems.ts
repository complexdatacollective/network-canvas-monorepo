import {
  type ProtocolValidationResult,
  validateProtocol,
} from '@codaco/protocol-validation';

import type { ProtocolSections } from '../../state/protocolContext.ts';
import { problemKey } from './classifyProblem.ts';
import { storedProtocol } from './stageDraftProtocol.ts';

/** Validates a protocol as the stage editor's check does: as a draft. */
export type ValidateCandidate = (
  protocol: unknown,
) => Promise<ProtocolValidationResult>;

export const validateDraft: ValidateCandidate = (protocol) =>
  validateProtocol(protocol, { draft: true });

const NO_PROBLEMS: ReadonlySet<string> = Object.freeze(new Set<string>());

/** The baseline of each stored reading, worked out once per reading. */
const BASELINES = new WeakMap<ProtocolSections, Promise<ReadonlySet<string>>>();

/**
 * The problems that the stored protocol already has, by `problemKey`: what a
 * draft of one stage is compared with, so that a problem outside that stage
 * refuses the save only when the draft causes it.
 *
 * A protocol whose schema version is still being written may be stored with
 * problems that later rules introduced. The data is development data, and the
 * researcher editing one stage did not cause those problems, so they do not
 * refuse a save of it. A stored protocol that cannot be assembled at all has
 * no baseline; the draft's own check says so.
 */
export function standingProblems(
  stored: ProtocolSections,
  validate: ValidateCandidate = validateDraft,
): Promise<ReadonlySet<string>> {
  const known = BASELINES.get(stored);
  if (known !== undefined) return known;
  const baseline = (async () => {
    let protocol: Record<string, unknown>;
    try {
      protocol = storedProtocol(stored);
    } catch {
      return NO_PROBLEMS;
    }
    const result = await validate(protocol);
    if (result.success) return NO_PROBLEMS;
    return new Set(
      result.error.issues.map((issue) => problemKey(issue, protocol)),
    );
  })();
  // A validation that failed is not a baseline: the next check asks again.
  baseline.catch(() => BASELINES.delete(stored));
  BASELINES.set(stored, baseline);
  return baseline;
}
