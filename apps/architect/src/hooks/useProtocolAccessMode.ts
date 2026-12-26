import { useLocation } from 'wouter';

import { useAppSelector } from '~/ducks/hooks';
import { getProtocolOwnedHere } from '~/ducks/modules/app';
import {
  useNestedEditorOpen,
  useStageDraft,
} from '~/protocolBuilder/editorDrafts';
import { getProtocol } from '~/selectors/protocol';

import { isStageEditorPath } from './useProtocolNavGuard';

/**
 * Whether this tab may edit the protocol behind the current `/protocol` route.
 *
 * This is the CAPABILITY question — what may this tab do? The CAUSE lives in
 * `getProtocolLockState`, which distinguishes "another tab holds the lock" from
 * "the reclaim is blocked on an unresolved draft conflict". Both deny writing
 * in exactly the same way, so they collapse to the same mode here; only the
 * copy that explains the situation to the researcher branches on the cause.
 *
 * - `no-protocol`: there is no protocol in the editing buffer. Nothing on a
 *   `/protocol` route can be written, because every reducer under
 *   `activeProtocol` no-ops against a null present. The route must not render.
 * - `editable`: this tab holds the cross-tab editor lock. Normal editing.
 * - `read-only`: this tab does not own the saved copy. Every page still
 *   renders, so the researcher can browse the whole protocol, but no control
 *   on it may edit — including undo and redo, which mutate the protocol and
 *   would be reverted on screen without ever reaching disk. Controls that
 *   only read (navigation, search, filters, preview, print, download) stay
 *   available. The persistence gate (`getProtocolOwnedHere`) is the backstop:
 *   a control that misses this has its write dropped rather than saved.
 * - `held-stage-editor`: this tab does not own the saved copy, but the stage
 *   editor on screen was granted its stage before that happened (the tab was
 *   demoted mid-edit, or a bfcache restore re-claimed the protocol and a peer
 *   answered "held"). Its draft is not part of the protocol and exists only
 *   here, so the editor keeps it rather than being made read-only underneath
 *   it — the banner explains that changes cannot be saved, and offers the real
 *   ways out. Keyed on the editor having been granted the stage, not on
 *   whether its draft is currently dirty: a dirty check flips back to clean
 *   the moment the user undoes to the committed values. A stage editor OPENED
 *   in a tab that did not own the protocol was never granted the stage, holds
 *   no draft, and is plain `read-only`.
 * - `held-nested-editor`: the same situation somewhere else in the protocol —
 *   a variable, entity-type, resource or rule editor open over the Codebook or
 *   the Resources page. Its draft lives in its own form store and reaches
 *   neither the protocol nor the stage draft (#1387). Keyed on an editor being
 *   OPEN rather than dirty, for the same stability reason as above.
 *
 *   This mode leaves the editor's controls live in a tab whose writes are
 *   dropped, which is safe on two counts that a later change could quietly
 *   remove. Every editor that registers a nested draft, except one, is a modal
 *   `Dialog`, and fresco-ui's `Modal` makes the rest of the document `inert` while one
 *   is open, so nothing behind it is reachable by pointer, keyboard or
 *   assistive technology; and the editor's own commit — the one control that
 *   IS reachable — is refused (`refusedCommitError`). The exception is the
 *   open row of the Codebook page, which makes the rest of that page read-only
 *   itself (`Codebook`), as any other editor that is not modal would have to. Once it closes, the page behind it is
 *   `read-only` like any other.
 */
export type ProtocolAccessMode =
  | 'no-protocol'
  | 'editable'
  | 'read-only'
  | 'held-stage-editor'
  | 'held-nested-editor';

export const useProtocolAccessMode = (): ProtocolAccessMode => {
  const [location] = useLocation();
  const hasProtocol = useAppSelector((state) => getProtocol(state) !== null);
  const ownedHere = useAppSelector(getProtocolOwnedHere);
  const nestedEditorOpen = useNestedEditorOpen();
  const stageEditorGranted = useStageDraft((draft) => draft.editing);

  if (!hasProtocol) return 'no-protocol';
  if (ownedHere) return 'editable';
  // Two editors can hold work that lives outside the protocol itself, and
  // neither may be made read-only while it does. Everywhere else an accepted
  // edit is already in the canonical row, so there is nothing to lose.
  if (isStageEditorPath(location) && stageEditorGranted) {
    return 'held-stage-editor';
  }
  if (nestedEditorOpen) return 'held-nested-editor';
  return 'read-only';
};
