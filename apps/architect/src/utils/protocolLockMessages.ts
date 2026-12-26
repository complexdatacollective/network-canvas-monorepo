import {
  createMessageError,
  type IntlShape,
  createAppIntl,
  defineMessages,
  type MessageDescriptor,
} from '@codaco/app-i18n/messages';

const defaultIntl = createAppIntl({ locale: 'en' });

import type { ProtocolLockState } from '~/ducks/modules/app';
const RECLAIM_BLOCKED_MESSAGES: Record<RefusalSurface, MessageDescriptor> =
  defineMessages({
    'stage': {
      id: 'architect.constants.utils.protocollockmessages.reclaimBlockedMessages.stage',
      defaultMessage:
        'These changes cannot be saved over the version the other tab saved. Choose whether to keep them or discard them first.',
      description:
        'Error in the stage editor when finishing editing is refused: the other tab saved the protocol meanwhile and this tab has unsaved stage changes. The researcher must choose to keep or discard them first.',
    },
    'nested-editor': {
      id: 'architect.constants.utils.protocollockmessages.reclaimBlockedMessages.nestedEditor',
      defaultMessage:
        'These changes cannot be saved over the version the other tab saved. Cancel this editor to continue, and you will be asked to confirm before anything in it is discarded.',
      description:
        'Error in a nested editor when finishing is refused: the other tab saved the protocol meanwhile. The researcher cancels the editor, after which they are asked to confirm discarding.',
    },
    // By the time this is reached both of the key form's fields hold something,
    // so that form is itself one of the things the reclaim is waiting on (see
    // `useNestedDraftDialog`). Pointing at a stage's unsaved changes instead
    // would send the researcher to answer a question that is not being asked.
    'api-key': {
      id: 'architect.constants.utils.protocollockmessages.reclaimBlockedMessages.apiKey',
      defaultMessage:
        'These changes cannot be saved over the version the other tab saved. Cancel this form to let the saved copy be read back, then create the key again.',
      description:
        'Error in the form for adding a Mapbox API key when creating the key is refused: the other tab saved the protocol meanwhile. The researcher cancels the form and creates the key again.',
    },
    // The two shapes a blocked reclaim has (#1387), named apart because the
    // researcher adding a file is not the one holding the reclaim up: each of
    // these has to send them to the dialog that is actually on screen.
    'asset-import-stage-draft': {
      id: 'architect.constants.utils.protocollockmessages.reclaimBlockedMessages.assetImportStageDraft',
      defaultMessage:
        'These changes cannot be saved over the version the other tab saved. Choose whether to keep your unsaved changes to that stage or discard them, then add the file again.',
      description:
        'Error shown when adding a resource file is refused: the other tab saved the protocol meanwhile and a stage with unsaved changes is waiting for a keep-or-discard choice. The researcher adds the file again afterwards.',
    },
    'asset-import-nested-editor': {
      id: 'architect.constants.utils.protocollockmessages.reclaimBlockedMessages.assetImportNestedEditor',
      defaultMessage:
        'These changes cannot be saved over the version the other tab saved. Finish or cancel the editor you still have open, then add the file again.',
      description:
        'Error shown when adding a resource file is refused: the other tab saved the protocol meanwhile and a nested editor is still open. The researcher finishes or cancels it, then adds the file again.',
    },
    // The wizard is not what holds the reclaim up either, and it sits in
    // front of whatever does. Closing it would discard what was typed, so the
    // way out says what is kept and names neither blocker.
    'study-details': {
      id: 'architect.constants.utils.protocollockmessages.reclaimBlockedMessages.studyDetails',
      defaultMessage:
        'These changes cannot be saved over the version the other tab saved. The study details you entered are kept. First choose whether to keep or discard this tab’s unsaved changes elsewhere in the protocol, then try again.',
      description:
        'Error on the last step of the study details dialog for the automated protocol review, when saving is refused: the other tab saved the protocol meanwhile and this tab has other unsaved changes waiting for a decision. The dialog stays open with what the researcher entered.',
    },
  });
const OPEN_ELSEWHERE_MESSAGES: Record<RefusalSurface, MessageDescriptor> =
  defineMessages({
    'stage': {
      id: 'architect.constants.utils.protocollockmessages.openElsewhereMessages.stage',
      defaultMessage:
        'This protocol is open in another tab, which holds the saved copy. Close the other tab to save these changes here.',
      description:
        'Error in the stage editor when finishing editing is refused because the protocol is open in another tab that holds the saved copy. The researcher closes the other tab.',
    },
    'nested-editor': {
      id: 'architect.constants.utils.protocollockmessages.openElsewhereMessages.nestedEditor',
      defaultMessage:
        'This protocol is open in another tab, which holds the saved copy. Close the other tab to save these changes here.',
      description:
        'Error in a nested editor when finishing is refused because the protocol is open in another tab that holds the saved copy. The researcher closes the other tab.',
    },
    'api-key': {
      id: 'architect.constants.utils.protocollockmessages.openElsewhereMessages.apiKey',
      defaultMessage:
        'This protocol is open in another tab, which holds the saved copy. Close the other tab, then create the key again.',
      description:
        'Error in the form for adding a Mapbox API key when creating the key is refused because the protocol is open in another tab that holds the saved copy. The researcher closes it, then creates the key again.',
    },
    // No reclaim is under way, so neither blocker is on screen: both asset-import
    // surfaces say the one thing that is true.
    'asset-import-stage-draft': {
      id: 'architect.constants.utils.protocollockmessages.openElsewhereMessages.assetImportStageDraft',
      defaultMessage:
        'This protocol is open in another tab, which holds the saved copy. Close the other tab, then add the file again.',
      description:
        'Error shown when adding a resource file is refused because the protocol is open in another tab that holds the saved copy. The researcher closes the other tab, then adds the file again.',
    },
    'asset-import-nested-editor': {
      id: 'architect.constants.utils.protocollockmessages.openElsewhereMessages.assetImportNestedEditor',
      defaultMessage:
        'This protocol is open in another tab, which holds the saved copy. Close the other tab, then add the file again.',
      description:
        'Error shown when adding a resource file is refused because the protocol is open in another tab that holds the saved copy. The researcher closes the other tab, then adds the file again.',
    },
    'study-details': {
      id: 'architect.constants.utils.protocollockmessages.openElsewhereMessages.studyDetails',
      defaultMessage:
        'This protocol is open in another tab, which holds the saved copy. What you have entered here is kept. Close the other tab, then try again.',
      description:
        'Error on the last step of the study details dialog for the automated protocol review, when saving is refused because the protocol is open in another tab that holds the saved copy. The dialog stays open with what the researcher entered; they close the other tab and press the button again.',
    },
  });

/**
 * Every surface that can refuse a commit because this tab does not hold the
 * saved copy of the protocol.
 *
 * The list is a value rather than only a type so that the tables below and the
 * tests over them are exhaustive against the SAME list: a surface added here
 * and nowhere else fails to compile, and one whose message reads like another
 * surface's fails a test rather than reaching a researcher.
 *
 * - `stage` — the stage editor's own Finished Editing.
 * - `nested-editor` — a nested editor whose Finish would write the canonical
 *   protocol.
 * - `api-key` — the API Key Browser's Create Key, which writes the protocol's
 *   own `assetManifest`.
 * - `asset-import-…` — adding a resource file, which writes a blob into a
 *   store keyed by protocol id and then names it in the manifest. This is the
 *   one surface that is not itself the thing holding the reclaim, so it is
 *   listed once per blocker; see `assetImportSurface`.
 * - `study-details` — the last step of the protocol review's study details
 *   wizard, which writes the details into the protocol. The wizard keeps what
 *   was typed in its own store, so a refusal leaves it open rather than
 *   closing it.
 */
export const REFUSAL_SURFACES = [
  'stage',
  'nested-editor',
  'api-key',
  'asset-import-stage-draft',
  'asset-import-nested-editor',
  'study-details',
] as const;

export type RefusalSurface = (typeof REFUSAL_SURFACES)[number];

declare const refusalMessageBrand: unique symbol;

/**
 * A refusal sentence, which nothing outside this module can produce.
 *
 * The brand is the enforcement the surface table alone cannot give: a payload
 * that carries a lock refusal declares its message as this type, so a fourth
 * surface writing its own sentences is a build error rather than a divergence
 * nobody notices. It is why the claim above is a claim about the code and not
 * a request in a comment.
 */
export type RefusalMessage = string & {
  readonly [refusalMessageBrand]: true;
};

/**
 * Why a commit raised in this tab was refused, or `null` when it may proceed.
 *
 * Every surface refuses for exactly the same two reasons, and what differs
 * between them is only the way OUT: the stage editor has a three-action choice
 * waiting on it, a nested editor is itself the thing that has to be resolved
 * first, the API Key Browser's work is a single key that has to be created
 * again afterwards, and a resource file has to be added again. So the way out
 * is a per-surface parameter, and everything else is shared.
 *
 * One whole sentence per case, never assembled from fragments, so all of it can
 * be localised.
 */

/**
 * Which asset-import surface a refusal is being raised from.
 *
 * `blockedByNestedEditor` must be the live answer to the same question
 * `useProtocolTabLock` branches on when it sets `reclaim-blocked`
 * (`nestedDrafts.hasOpen()`) — it is checked there FIRST, before stage-draft
 * dirtiness, and it is what decides which of `NestedDraftReclaimDialog` and
 * `StageDraftConflictDialog` is the one on screen. Asking any other question
 * here sends the researcher to answer one that nobody is asking.
 */
export const assetImportSurface = (
  blockedByNestedEditor: boolean,
): RefusalSurface =>
  blockedByNestedEditor
    ? 'asset-import-nested-editor'
    : 'asset-import-stage-draft';

export const refusedCommitMessage = (
  lockState: ProtocolLockState,
  surface: RefusalSurface,
  intl: IntlShape = defaultIntl,
): RefusalMessage | null => {
  if (lockState === 'owned') return null;

  const message =
    lockState === 'reclaim-blocked'
      ? intl.formatMessage(RECLAIM_BLOCKED_MESSAGES[surface])
      : intl.formatMessage(OPEN_ELSEWHERE_MESSAGES[surface]);

  // The one place the brand is applied, which is what makes it mean "this
  // came from the table above".
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  return message as RefusalMessage;
};

export function refusedCommitDescriptor(
  lockState: ProtocolLockState,
  surface: RefusalSurface,
): MessageDescriptor | null {
  return lockState === 'owned'
    ? null
    : lockState === 'reclaim-blocked'
      ? RECLAIM_BLOCKED_MESSAGES[surface]
      : OPEN_ELSEWHERE_MESSAGES[surface];
}

/** Submit-result form errors retain the descriptor while the failed state stays visible. */
export function refusedCommitError(
  lockState: ProtocolLockState,
  surface: RefusalSurface,
): string | null {
  const message = refusedCommitDescriptor(lockState, surface);
  return message ? createMessageError(message) : null;
}
