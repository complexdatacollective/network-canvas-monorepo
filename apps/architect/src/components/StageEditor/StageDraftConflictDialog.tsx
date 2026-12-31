import { createElement, useEffect, useLayoutEffect, useRef } from 'react';
import { useStore } from 'react-redux';
import { v4 as uuid } from 'uuid';
import { useLocation } from 'wouter';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { protocolSections } from '@codaco/protocol-builder-core/sections/protocol-sections';
import { stageDraftProtocol } from '@codaco/protocol-builder/form/stageCheck/stageDraftProtocol';
import { stageDraftFromDocument } from '@codaco/protocol-builder/stageDocument';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { useAppDispatch, useAppSelector } from '~/ducks/hooks';
import {
  getProtocolLockState,
  getProtocolReclaimChoiceRequest,
} from '~/ducks/modules/app';
import type { RootState } from '~/ducks/store';
import { leaveWithoutAsking } from '~/hooks/useProtocolNavGuard';
import {
  nestedDrafts,
  openStage,
  useNestedEditorOpen,
} from '~/protocolBuilder/editorDrafts';
import { getProtocol } from '~/selectors/protocol';
import { downloadActiveProtocol } from '~/utils/downloadActiveProtocol';

const messages = defineMessages({
  downloadACopy: {
    id: 'architect.stageEditor.stageDraftConflictDialog.downloadACopy',
    defaultMessage: 'Download a Copy',
    description:
      'Button in the dialog asking what to do with unsaved stage changes after the other tab closed. Downloads a copy of the protocol including the unsaved stage changes; the dialog then asks again.',
  },
  discardMyChanges: {
    id: 'architect.stageEditor.stageDraftConflictDialog.discardMyChanges',
    defaultMessage: 'Discard My Changes',
    description:
      'Button in the dialog asking what to do with unsaved stage changes. Leaves the stage editor and throws away the unsaved changes to the stage, keeping the version the other tab saved. It cannot be undone.',
  },
  decideLater: {
    id: 'architect.stageEditor.stageDraftConflictDialog.decideLater',
    defaultMessage: 'Decide Later',
    description:
      'Button in the dialog asking what to do with unsaved stage changes. Closes the dialog without choosing; nothing is changed or discarded.',
  },
});

/**
 * Asks the researcher what to do when the tab holding this protocol closes
 * while an unsaved stage draft is open here.
 *
 * The two versions cannot be combined. Saving the stage from here would write
 * it over a protocol this tab last read before the other tab saved; loading
 * the saved version replaces the editing buffer and takes the unsaved stage
 * with it. Architect resolves neither on its own — the
 * researcher is offered a way to keep the work and a way to give it up, and
 * until one is chosen nothing is written, reloaded or discarded. Dismissing the
 * dialog leaves the tab exactly as it was, with ProtocolLockBanner still
 * explaining why nothing can be saved.
 */

const CONFLICT_TITLE = defineMessages({
  message: {
    id: 'architect.constants.components.stageeditor.stagedraftconflictdialog.conflictTitle',
    defaultMessage: 'Choose what to do with your unsaved changes',
    description:
      'Title of the dialog shown when the other browser tab holding the protocol closes while this tab has unsaved changes to a stage. Offers to download a copy, discard the changes, or decide later.',
  },
}).message;

const PENDING_DESCRIPTION = defineMessages({
  message: {
    id: 'architect.constants.components.stageeditor.stagedraftconflictdialog.pendingDescription',
    defaultMessage:
      'The other tab has been closed, so this protocol can be edited here again. Your unsaved changes to this stage were made before that tab saved its own version, and there is no safe way to combine the two. You can download a copy of the protocol as it stands here, with your changes to this stage included in it — that copy will not contain anything the other tab saved. Loading the saved version instead discards your unsaved changes to this stage.',
    description:
      'Body of the dialog asking what to do with unsaved stage changes after the other browser tab closed. Explains that the two versions cannot be combined and describes what downloading a copy or discarding the changes does.',
  },
}).message;

const DOWNLOADED_DESCRIPTION = defineMessages({
  message: {
    id: 'architect.constants.components.stageeditor.stagedraftconflictdialog.downloadedDescription',
    defaultMessage:
      'Your copy has been downloaded. It contains your changes to this stage, but not the changes the other tab saved, so keep it alongside your protocol rather than in place of it. Nothing in this tab has been changed yet. Loading the saved version now discards your unsaved changes to this stage.',
    description:
      'Body of the same dialog after the researcher has pressed Download a Copy. Confirms the copy was downloaded, says what it does and does not contain, and repeats that loading the saved version discards the unsaved stage changes.',
  },
}).message;

type StageDraftConflictDialogProps = {
  /** The stage being edited, or `null` when the editor is creating one. */
  stageId: string | null;
  /** Insert position for a stage being created. */
  insertAtIndex?: number;
};

const StageDraftConflictDialog = ({
  stageId,
  insertAtIndex,
}: StageDraftConflictDialogProps) => {
  const dispatch = useAppDispatch();
  const reduxStore = useStore<RootState>();
  const { openDialog, closeDialog } = useDialog();
  const [, setLocation] = useLocation();
  // An OPEN nested editor is asked about first (NestedDraftReclaimDialog): the
  // download offered below builds its file from the stage draft, which does not
  // contain that editor's values, so offering it here would hand the researcher
  // a copy silently missing them. Once the inner editor is finished its values
  // ARE in the draft, and this choice becomes the right one to ask.
  //
  // Open, not dirty, because that is the condition `useProtocolTabLock` itself
  // stops on — an untouched editor is seeded from the buffer a reclaim
  // replaces, so it is no safer (see `useNestedEditorOpen`). Gating this on
  // dirtiness instead put both dialogs on screen at once for a pristine open
  // editor, each telling the researcher to do something different.
  const nestedEditorOpen = useNestedEditorOpen();
  const conflictPending = useAppSelector(
    (state) => getProtocolLockState(state) === 'reclaim-blocked',
  );
  const stageConflictPending = conflictPending && !nestedEditorOpen;
  // Bumped by ProtocolLockBanner when the researcher asks to see the choice
  // again after dismissing it. A change re-runs the effect below, which closes
  // anything still open and asks afresh.
  const choiceRequest = useAppSelector(getProtocolReclaimChoiceRequest);

  // Everything the ask needs, read at the moment it is used. Depending on these
  // directly would restart the effect whenever one changed identity, which
  // means a second dialog stacked on the first. Refreshed in a layout effect,
  // which runs before the passive effect below reads it.
  const latest = useRef({
    closeDialog,
    dispatch,
    insertAtIndex,
    openDialog,
    reduxStore,
    setLocation,
    stageId,
  });
  useLayoutEffect(() => {
    latest.current = {
      closeDialog,
      dispatch,
      insertAtIndex,
      openDialog,
      reduxStore,
      setLocation,
      stageId,
    };
  });

  const openDialogId = useRef<string | null>(null);

  useEffect(() => {
    if (!stageConflictPending) return undefined;
    // `useNestedEditorOpen` reads its snapshot during render, so an editor that
    // registers in the same commit as this mount is still invisible to it when
    // this effect runs — and `ask` opens its dialog synchronously, before the
    // re-render carrying the true answer could take it away again. The live
    // registry decides. Returning here is not a dead end: that re-render is
    // already scheduled, and the close that eventually resolves the editor
    // flips `stageConflictPending` back on and re-runs this.
    if (nestedDrafts.hasOpen()) return undefined;
    let cancelled = false;

    // The protocol as it stands in this tab, with the draft applied exactly
    // as the editor's check assembles it (`stageDraftProtocol`): the stage as
    // the form holds it, placed where a save would put it, the shared words
    // and the codebook changes a save would write. The same protocol Preview
    // launches, so what the researcher gets is what they see. Not validated:
    // a rescue download has to work for an unfinished stage.
    const downloadWithDraft = async (): Promise<boolean> => {
      const {
        dispatch: run,
        openDialog: ask,
        reduxStore: store,
      } = latest.current;
      const protocol = getProtocol(store.getState());
      if (!protocol) return false;

      // Read at the moment the copy is built, from the editor's own form, so
      // the one download offered to save this work is not missing the last few
      // seconds of typing.
      const { stage, interfaceText, codebook } = openStage.getSnapshot();
      const withDraft =
        stage === undefined
          ? protocol
          : protocolWithDraft(protocol, stage, {
              wording: interfaceText,
              staged: codebook,
              creation:
                latest.current.stageId === null
                  ? { position: latest.current.insertAtIndex }
                  : undefined,
            });

      return await downloadActiveProtocol(run, ask, withDraft);
    };

    const ask = async () => {
      let downloaded = false;

      for (;;) {
        if (cancelled) return;
        const id = uuid();
        openDialogId.current = id;
        const choice = await latest.current.openDialog({
          id,
          type: 'choice',
          intent: 'warning',
          size: 'readable',
          title: createElement(AppMessage, { message: CONFLICT_TITLE }),
          description: downloaded
            ? createElement(AppMessage, { message: DOWNLOADED_DESCRIPTION })
            : createElement(AppMessage, { message: PENDING_DESCRIPTION }),
          actions: {
            // Keeping the work leads: it is the only action here that loses
            // nothing, and the other one cannot be taken back.
            // Short enough that all three fit one row of the dialog footer,
            // which does not wrap; the description carries the detail.
            primary: {
              label: createElement(AppMessage, {
                message: messages.downloadACopy,
              }),
              value: 'download' as const,
            },
            secondary: {
              label: createElement(AppMessage, {
                message: messages.discardMyChanges,
              }),
              value: 'discard' as const,
            },
            cancel: {
              label: createElement(AppMessage, {
                message: messages.decideLater,
              }),
              value: null,
            },
          },
        });
        // Only if it is still ours: a re-ask started by `choiceRequest` has
        // already put its own id here, and clearing that would orphan its
        // dialog with no way to take it off the screen.
        if (openDialogId.current === id) openDialogId.current = null;
        if (cancelled) return;

        if (choice === 'download') {
          // The question is still open after a download, so it is asked again —
          // now saying that the copy exists.
          downloaded = (await downloadWithDraft()) || downloaded;
          continue;
        }

        if (choice === 'discard') {
          // Leaving the editor IS discarding the draft — it lives in that
          // form and nowhere else — and it is also what releases the blocked
          // reclaim: `useProtocolTabLock` sees the draft close, re-reads the
          // saved copy, and hands editing back.
          leaveWithoutAsking(() => latest.current.setLocation('/protocol'));
        }

        return;
      }
    };

    void ask();

    return () => {
      cancelled = true;
      const id = openDialogId.current;
      openDialogId.current = null;
      // The question stopped being the right one — the other tab re-claimed the
      // protocol, or the draft was discarded from the banner instead. Take the
      // dialog away rather than leave a stale choice on screen.
      if (id) void latest.current.closeDialog(id, null);
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a new `choiceRequest` (the banner asking to see this again) is the trigger to close and re-ask; its value is not needed
  }, [stageConflictPending, choiceRequest]);

  return null;
};

export default StageDraftConflictDialog;

/**
 * `protocol` with the editor's draft in it, as the editor's check assembles
 * it. A draft the protocol could not take (no settings to build on) leaves the
 * protocol as it is: the download still saves everything else.
 */
function protocolWithDraft(
  protocol: CurrentProtocol,
  stage: NonNullable<ReturnType<typeof openStage.getSnapshot>['stage']>,
  {
    wording,
    staged,
    creation,
  }: Readonly<{
    wording: ReturnType<typeof openStage.getSnapshot>['interfaceText'];
    staged: ReturnType<typeof openStage.getSnapshot>['codebook'];
    creation: Readonly<{ position?: number | undefined }> | undefined;
  }>,
): CurrentProtocol {
  try {
    const { identity, fields } = stageDraftFromDocument(stage);
    const assembled = stageDraftProtocol({
      stored: Object.fromEntries(protocolSections(protocol)),
      identity,
      fields,
      wording,
      staged,
      creation,
    }).protocol;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the protocol this tab holds with the stage as the form holds it; a rescue download carries unfinished work, so it is not validated (the download refuses what it cannot write)
    return assembled as CurrentProtocol;
  } catch {
    return protocol;
  }
}
