import type { StageCheckSnapshot } from '@codaco/protocol-builder/stage-editor-contract';

/**
 * Why the stage on screen cannot be previewed now, read from the editor's one
 * check of the draft: the same check a save obeys, so Preview is available
 * exactly when a save would be accepted (and the rest of the protocol has no
 * problems of its own).
 *
 * - `checking`: the first check since the stage opened has not finished.
 * - `refused`: the check refuses the draft. Whether its problems are listed
 *   under Issues is the Issues list's own answer (`useIssuesToolbarControl`'s
 *   `listed`), not the check's: a field left empty refuses the draft and is
 *   not listed until a save or a preview is refused, and the tooltip must not
 *   point to a list that is not there.
 * - `unchecked`: the protocol could not be read, so nothing was checked.
 *   `message` is the check's own encoded reason.
 * - `standing`: the stage is fine, and the protocol has problems outside it
 *   that were there before it was opened.
 */
export type PreviewBlock =
  | Readonly<{ reason: 'checking' | 'refused' | 'standing' }>
  | Readonly<{ reason: 'unchecked'; message: string }>;

/**
 * The block on Preview for a snapshot of the check, or `undefined` when the
 * draft can be previewed. While a newer check is pending the last result
 * stands, so the button does not flicker as the researcher types; pressing it
 * waits for the result for the draft on screen.
 */
export function previewBlockOf(
  snapshot: StageCheckSnapshot,
): PreviewBlock | undefined {
  const { result } = snapshot;
  if (result === undefined) return { reason: 'checking' };
  if (result.status === 'unchecked') {
    return { reason: 'unchecked', message: result.uncheckedReason ?? '' };
  }
  if (!result.accepted) return { reason: 'refused' };
  if (!result.previewable) return { reason: 'standing' };
  return undefined;
}
