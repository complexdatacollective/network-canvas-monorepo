import {
  ArrowLeftToLine,
  Check,
  Download,
  Save,
  Send,
  Share,
} from 'lucide-react';
import {
  createElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useLocation } from 'wouter';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { DropdownMenuItem } from '@codaco/fresco-ui/DropdownMenu';
import {
  ToolbarButton,
  ToolbarGroup,
  ToolbarMenu,
  ToolbarSeparator,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { useProtocolIssuesToolbarControl } from '~/components/Issues';
import { usePreviewLauncher } from '~/components/PreviewHost/usePreviewLauncher';
import { useAppDispatch, useAppSelector } from '~/ducks/hooks';
import { getActiveProtocolId } from '~/ducks/modules/app';
import { useProtocolUndoRedo } from '~/hooks/useProtocolUndoRedo';
import { useSingleFlight } from '~/hooks/useSingleFlight';
import { getProtocol } from '~/selectors/protocol';
import type { ProtocolSourceRef } from '~/templates';
import {
  isProtocolSourceAuthoringEnabled,
  saveProtocolSource,
} from '~/templates/source-authoring';
import {
  downloadActiveProtocol,
  downloadSavedProtocol,
} from '~/utils/downloadActiveProtocol';
import { getStoredProtocol } from '~/utils/protocolLibrary';
import { reportError } from '~/utils/reportError';
import { sendProtocolToInterviewer } from '~/utils/sendToInterviewer';

import { ProtocolFailureDetails } from '../protocolOpenDialogs';
import { useActionToolbar } from './ActionToolbar';
import { HistoryToolbarControls } from './historyToolbarItems';
import { usePreviewToolbarGroup } from './PreviewToolbarGroup';
const chromeMessages = defineMessages({
  returnToStages: {
    id: 'architect.chrome.projectNav.projectActions.returnToStages',
    defaultMessage: 'Return to Stages',
    description:
      'Label of the toolbar button, shown on the Resources, Codebook, Languages and Summary pages, that goes back to the Stages page showing the stage timeline.',
  },
  returnToStartScreen: {
    id: 'architect.chrome.projectNav.projectActions.returnToStartScreen',
    defaultMessage: 'Return to Start Screen',
    description:
      'Label of the toolbar button, shown on the Stages page, that closes the protocol and goes back to the start screen listing protocols.',
  },
});
const messages = defineMessages({
  saveProtocolSource: {
    id: 'architect.projectNav.projectActions.saveProtocolSource',
    defaultMessage: 'Save protocol source?',
    description:
      'Title of the confirmation dialog, shown only in developer builds, asking whether to write the open protocol back to the protocol source files of the repository.',
  },
  willOverwriteTheCanonical: {
    id: 'architect.projectNav.projectActions.willOverwriteTheCanonical',
    defaultMessage:
      '"{value1}" will overwrite the canonical protocol source files in this repository.',
    description:
      'Body of the Save protocol source confirmation dialog. value1 is the protocol name; the source files are the protocol files kept in the developer repository.',
  },
  saveToSource: {
    id: 'architect.projectNav.projectActions.saveToSource',
    defaultMessage: 'Save to source',
    description:
      'Label of the toolbar button, and of the confirm button in its dialog, that writes the open protocol to the protocol source files in the developer repository.',
  },
  sourceSaveFailed: {
    id: 'architect.projectNav.projectActions.sourceSaveFailed',
    defaultMessage: 'Source save failed',
    description:
      'Title of the error dialog shown when writing the protocol to the source files failed.',
  },
  couldNotBeSaved: {
    id: 'architect.projectNav.projectActions.couldNotBeSaved',
    defaultMessage:
      '"{protocolName}" could not be saved to source. Check the source files and your write permissions, then try again.',
    description:
      'Body of the error dialog shown when writing the protocol to the source files failed. protocolName is the protocol name; technical details follow below it.',
  },
  oK: {
    id: 'architect.projectNav.projectActions.oK',
    defaultMessage: 'OK',
    description:
      'Button that dismisses the dialog reporting the result of saving the protocol to source.',
  },
  protocolSourceSaved: {
    id: 'architect.projectNav.projectActions.protocolSourceSaved',
    defaultMessage: 'Protocol source saved',
    description:
      'Title of the dialog confirming the protocol was written to the source files.',
  },
  wasSavedTo: {
    id: 'architect.projectNav.projectActions.wasSavedTo',
    defaultMessage:
      '"{protocolName}" was saved to {path}. {writtenCount, plural, one {# asset was written} other {# assets were written}} and {removedCount, plural, one {# stale asset was removed} other {# stale assets were removed}}.',
    description:
      'Body of the dialog confirming the protocol was written to the source files. protocolName is the protocol name, path is where the protocol file was written, writtenCount is the number of asset files written, removedCount is the number of outdated asset files removed.',
  },
  export: {
    id: 'architect.projectNav.projectActions.export',
    defaultMessage: 'Export',
    description:
      'Toolbar button that opens a menu of ways to get the protocol out of Architect: Download (save it as a file) and Send to Interviewer.',
  },
  downloaded: {
    id: 'architect.projectNav.projectActions.downloaded',
    defaultMessage: 'Downloaded',
    description:
      'Label of the Export toolbar button for a moment after the protocol was saved as a file with Download.',
  },
  downloading: {
    id: 'architect.projectNav.projectActions.downloading',
    defaultMessage: 'Downloading...',
    description:
      'Label of the Export toolbar button while the protocol is being saved as a file with Download.',
  },
  download: {
    id: 'architect.projectNav.projectActions.download',
    defaultMessage: 'Download',
    description:
      'Item in the Export menu that saves the protocol as a .netcanvas file.',
  },
  sendToInterviewer: {
    id: 'architect.projectNav.projectActions.sendToInterviewer',
    defaultMessage: 'Send to Interviewer',
    description:
      'Item in the Export menu, below Download. It opens Interviewer (the app that runs interviews) in a new browser tab and passes it this protocol to import.',
  },
  sending: {
    id: 'architect.projectNav.projectActions.sending',
    defaultMessage: 'Sending...',
    description:
      'Label of the Export toolbar button while Interviewer opens in a new browser tab and the protocol is passed to it by Send to Interviewer.',
  },
  sent: {
    id: 'architect.projectNav.projectActions.sent',
    defaultMessage: 'Sent',
    description:
      'Label of the Export toolbar button for a moment after Interviewer received the protocol from Send to Interviewer.',
  },
  saved: {
    id: 'architect.projectNav.projectActions.saved',
    defaultMessage: 'Saved',
    description:
      'Label of the Save to source toolbar button for a moment after the protocol was written to the source files.',
  },
  addAStageToPreview: {
    id: 'architect.projectNav.projectActions.addAStageToPreview',
    defaultMessage: 'Add a stage before you preview the interview.',
    description:
      'Shown when the researcher points at or focuses the Preview button in the toolbar of the Stages page while the protocol has no stages yet, so there is nothing to preview. A stage is one step of an interview.',
  },
  saving: {
    id: 'architect.projectNav.projectActions.saving',
    defaultMessage: 'Saving...',
    description:
      'Label of the Save to source toolbar button while the protocol is being written to the source files.',
  },
});

/**
 * What this page is doing with the protocol, which decides which actions are
 * honest to offer. There are two unrelated reasons a page can be read-only, and
 * they call for opposite answers on history recovery — so they are named
 * separately rather than sharing one `readOnly` flag that the next change would
 * conflate again.
 *
 * - `authoring`: the ordinary editor pages. Everything is offered.
 * - `report`: the page presents the protocol rather than authoring it (the
 *   Summary report). Save-to-source is hidden — it overwrites the canonical
 *   protocol source files and exists only in source-authoring dev builds — but
 *   undo and redo stay: this tab still owns the saved copy, so history recovery
 *   reaches disk exactly as it does anywhere else (#1389).
 * - `locked`: another tab owns the saved copy, so autosave is refused and the
 *   library write behind any change here is dropped. Undo and redo go too: they
 *   mutate the protocol, so offering them would rewind what is on screen and
 *   never reach disk. Only actions that read the protocol are left, and
 *   Download reads the saved copy the other tab is writing rather than this
 *   tab's own.
 */
export type ProjectActionsMode = 'authoring' | 'report' | 'locked';

type ProjectActionsProps = {
  additionalActions?: ReactNode;
  mode?: ProjectActionsMode;
};

const ProjectActions = ({
  additionalActions,
  mode = 'authoring',
}: ProjectActionsProps) => {
  const intl = useAppIntl();
  const dispatch = useAppDispatch();
  const activeProtocolId = useAppSelector(getActiveProtocolId);
  const protocol = useAppSelector(getProtocol);
  const { openDialog } = useDialog();
  const {
    canUndo,
    canRedo,
    undo: scopedUndo,
    redo: scopedRedo,
  } = useProtocolUndoRedo();
  const [location, setLocation] = useLocation();
  const returnsToTimeline = [
    '/protocol/assets',
    '/protocol/codebook',
    '/protocol/experiments',
    '/protocol/localization',
    '/protocol/summary',
  ].includes(location);
  const returnDestination = returnsToTimeline ? '/protocol' : '/';
  const returnLabel = returnsToTimeline
    ? intl.formatMessage(chromeMessages.returnToStages)
    : intl.formatMessage(chromeMessages.returnToStartScreen);
  const handleReturn = useCallback(
    () => setLocation(returnDestination),
    [returnDestination, setLocation],
  );

  const [isExporting, setIsExporting] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendSuccess, setSendSuccess] = useState(false);
  // Held against the protocol it was read for, and matched against the active
  // one below. A protocol whose row has not been read yet therefore has no
  // source ref — rather than briefly carrying the previous protocol's, which
  // is what save-to-source would have written over.
  const [loadedSourceRef, setLoadedSourceRef] = useState<{
    protocolId: string;
    ref: ProtocolSourceRef | null;
  } | null>(null);
  const sourceRef =
    loadedSourceRef && loadedSourceRef.protocolId === activeProtocolId
      ? loadedSourceRef.ref
      : null;
  const [isSavingSource, setIsSavingSource] = useState(false);
  const [sourceSaveSuccess, setSourceSaveSuccess] = useState(false);

  const handleUndo = useCallback(() => scopedUndo(), [scopedUndo]);
  const handleRedo = useCallback(() => scopedRedo(), [scopedRedo]);

  /*
    Both of these run once at a time because `useSingleFlight` says so, not
    because their button is disabled while they run. `disabled` is a rendering
    of state the second click in a tick has not seen yet, it covers only the
    one control, and each call's own `finally` would clear it while the other
    was still going. Save-to-source overwrites the canonical protocol source
    files in the repository; a download builds and writes a file. Neither is
    something to run twice by accident.
  */
  const runDownload = useCallback(async () => {
    // Both items report on the one Export button; only the latest may.
    setSendSuccess(false);
    setIsExporting(true);
    try {
      // Reading, so offered in every mode — but a tab that does not own the
      // saved copy writes that copy, not its own possibly stale one.
      const downloaded =
        mode === 'locked' && activeProtocolId
          ? await downloadSavedProtocol(dispatch, openDialog, activeProtocolId)
          : await downloadActiveProtocol(dispatch, openDialog);
      if (!downloaded) return;
      setDownloadSuccess(true);
    } finally {
      setIsExporting(false);
    }
    // oxlint-disable-next-line react/memo-dependencies -- every listed value is read; the rule cannot follow a try/finally and reports each dependency of one as unused
  }, [activeProtocolId, dispatch, mode, openDialog]);
  const handleDownload = useSingleFlight(runDownload);

  // Opens Interviewer's tab synchronously, inside this click, before anything
  // is awaited: a tab opened later is blocked as a pop-up.
  const runSend = useCallback(async () => {
    setDownloadSuccess(false);
    setIsSending(true);
    try {
      // Like Download: a tab that does not own the saved copy sends that copy.
      const sent = await sendProtocolToInterviewer(openDialog, async () => {
        if (mode === 'locked' && activeProtocolId) {
          const row = await getStoredProtocol(activeProtocolId);
          if (!row) {
            throw new Error('No saved copy of the open protocol to send');
          }
          return { protocol: row.protocol, protocolId: activeProtocolId };
        }
        if (!protocol) throw new Error('No active protocol to send');
        return { protocol, protocolId: activeProtocolId ?? undefined };
      });
      if (sent) setSendSuccess(true);
    } finally {
      setIsSending(false);
    }
    // oxlint-disable-next-line react/memo-dependencies -- every listed value is read; the rule cannot follow a try/finally and reports each dependency of one as unused
  }, [activeProtocolId, mode, openDialog, protocol]);
  const handleSend = useSingleFlight(runSend);

  const runSaveSource = useCallback(async () => {
    if (!activeProtocolId || !sourceRef || !protocol) {
      return;
    }

    const confirmed = await openDialog({
      type: 'choice',
      intent: 'warning',
      title: createElement(AppMessage, {
        message: messages.saveProtocolSource,
      }),
      description: createElement(AppMessage, {
        message: messages.willOverwriteTheCanonical,
        values: {
          value1: protocol.name,
        },
      }),
      actions: {
        primary: {
          label: createElement(AppMessage, { message: messages.saveToSource }),
          value: true,
        },
        cancel: {
          label: createElement(AppMessage, { message: commonMessages.cancel }),
          value: false,
        },
      },
    });

    if (confirmed !== true) {
      return;
    }

    try {
      setIsSavingSource(true);
      const result = await saveProtocolSource({
        sourceRef,
        protocol,
        protocolId: activeProtocolId,
      });

      if (!result.ok) {
        const detail = [result.error, ...(result.issues ?? [])]
          .filter(Boolean)
          .join('\n');
        void openDialog({
          type: 'acknowledge',
          intent: 'destructive',
          title: createElement(AppMessage, {
            message: messages.sourceSaveFailed,
          }),
          description: (
            <AppMessage
              message={messages.couldNotBeSaved}
              values={{ protocolName: protocol.name }}
            />
          ),
          children: <ProtocolFailureDetails detail={detail} />,
          actions: {
            primary: {
              label: createElement(AppMessage, { message: messages.oK }),
              value: true,
            },
          },
        });
        return;
      }

      setSourceSaveSuccess(true);
      void openDialog({
        type: 'acknowledge',
        intent: 'success',
        title: createElement(AppMessage, {
          message: messages.protocolSourceSaved,
        }),
        description: createElement(AppMessage, {
          message: messages.wasSavedTo,
          values: {
            protocolName: protocol.name,
            path: result.writtenProtocolPath,
            writtenCount: result.writtenAssets.length,
            removedCount: result.removedAssets.length,
          },
        }),
        actions: {
          primary: {
            label: createElement(AppMessage, { message: messages.oK }),
            value: true,
          },
        },
      });
    } catch (error) {
      const { message } = reportError(error);
      void openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title: createElement(AppMessage, {
          message: messages.sourceSaveFailed,
        }),
        description: (
          <AppMessage
            message={messages.couldNotBeSaved}
            values={{ protocolName: protocol.name }}
          />
        ),
        children: <ProtocolFailureDetails detail={message} />,
        actions: {
          primary: {
            label: createElement(AppMessage, { message: messages.oK }),
            value: true,
          },
        },
      });
    } finally {
      setIsSavingSource(false);
    }
  }, [activeProtocolId, openDialog, protocol, sourceRef]);
  const handleSaveSource = useSingleFlight(runSaveSource);

  useEffect(() => {
    let cancelled = false;

    if (!isProtocolSourceAuthoringEnabled || !activeProtocolId) {
      return () => {
        cancelled = true;
      };
    }

    const protocolId = activeProtocolId;
    void (async () => {
      try {
        const row = await getStoredProtocol(protocolId);
        if (!cancelled) {
          setLoadedSourceRef({ protocolId, ref: row?.sourceRef ?? null });
        }
      } catch (error) {
        reportError(error);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeProtocolId]);

  useEffect(() => {
    if (!downloadSuccess) return undefined;
    const timer = setTimeout(() => setDownloadSuccess(false), 2000);
    return () => clearTimeout(timer);
  }, [downloadSuccess]);

  useEffect(() => {
    if (!sendSuccess) return undefined;
    const timer = setTimeout(() => setSendSuccess(false), 2000);
    return () => clearTimeout(timer);
  }, [sendSuccess]);

  useEffect(() => {
    if (!sourceSaveSuccess) return undefined;
    const timer = setTimeout(() => setSourceSaveSuccess(false), 2000);
    return () => clearTimeout(timer);
  }, [sourceSaveSuccess]);

  const canSaveToSource =
    mode === 'authoring' &&
    isProtocolSourceAuthoringEnabled &&
    activeProtocolId !== null &&
    protocol !== null &&
    sourceRef !== null;

  // A history operation is a protocol mutation, so it belongs to the tab that
  // owns the saved copy — and only to it. See `ProjectActionsMode`.
  const canRecoverHistory = mode !== 'locked';
  const showHistoryActions = canRecoverHistory && (canUndo || canRedo);

  const issuesControl = useProtocolIssuesToolbarControl();

  // The Stages page previews the whole interview, from its first stage.
  const offersPreview = location === '/protocol';
  const hasStages = (protocol?.stages.length ?? 0) > 0;
  const resolvePreview = useCallback(
    () =>
      Promise.resolve(
        protocol && protocol.stages.length > 0
          ? { protocol, startStage: 0 }
          : undefined,
      ),
    [protocol],
  );
  const { preview, isOpening: isOpeningPreview } =
    usePreviewLauncher(resolvePreview);
  const previewStart = useMemo(
    () => (protocol ? { protocol, stageIndex: 0 } : undefined),
    [protocol],
  );
  const previewGroup = usePreviewToolbarGroup({
    isOpening: isOpeningPreview,
    unavailableReason: hasStages
      ? undefined
      : intl.formatMessage(messages.addAStageToPreview),
    start: previewStart,
    onPreview: preview,
  });

  const toolbarProps = useMemo(
    () => ({
      leadingActions: showHistoryActions ? (
        <HistoryToolbarControls
          key="history-controls"
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={handleUndo}
          onRedo={handleRedo}
        />
      ) : undefined,
      children: [
        <ToolbarGroup
          key="project-navigation"
          aria-label={'Navigation actions'}
        >
          <ToolbarButton
            icon={<ArrowLeftToLine className="rtl:rotate-180" />}
            collapsible
            onClick={handleReturn}
          >
            {returnLabel}
          </ToolbarButton>
        </ToolbarGroup>,
        <ToolbarSeparator key="project-navigation-separator" />,
        additionalActions ? (
          <ToolbarGroup key="additional" aria-label={'Additional actions'}>
            {additionalActions}
          </ToolbarGroup>
        ) : null,
        additionalActions ? (
          <ToolbarSeparator key="additional-separator" />
        ) : null,
        issuesControl ? (
          <ToolbarGroup key="issues" aria-label={'Issues'}>
            {issuesControl}
          </ToolbarGroup>
        ) : null,
        issuesControl ? <ToolbarSeparator key="issues-separator" /> : null,
        offersPreview ? previewGroup : null,
        offersPreview ? <ToolbarSeparator key="preview-separator" /> : null,
        <ToolbarGroup key="export" aria-label={'Export actions'}>
          {/* Export stays last: it is the action an overflowing toolbar
              keeps in view. While an item runs, or just after, the button
              says how it went in place of its own name. */}
          <ToolbarMenu
            trigger={
              <ToolbarButton
                icon={downloadSuccess || sendSuccess ? <Check /> : <Share />}
                variant="default"
                className="bg-sea-green text-white"
                disabled={isExporting || isSending}
              >
                {downloadSuccess
                  ? intl.formatMessage(messages.downloaded)
                  : sendSuccess
                    ? intl.formatMessage(messages.sent)
                    : isExporting
                      ? intl.formatMessage(messages.downloading)
                      : isSending
                        ? intl.formatMessage(messages.sending)
                        : intl.formatMessage(messages.export)}
              </ToolbarButton>
            }
          >
            <DropdownMenuItem icon={<Download />} onClick={handleDownload}>
              {intl.formatMessage(messages.download)}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<Send />} onClick={handleSend}>
              {intl.formatMessage(messages.sendToInterviewer)}
            </DropdownMenuItem>
          </ToolbarMenu>
        </ToolbarGroup>,
        canSaveToSource ? <ToolbarSeparator key="source-separator" /> : null,
        canSaveToSource ? (
          <ToolbarGroup key="source" aria-label={'Source actions'}>
            <ToolbarButton
              icon={sourceSaveSuccess ? <Check /> : <Save />}
              collapsible
              disabled={isSavingSource}
              onClick={handleSaveSource}
            >
              {sourceSaveSuccess
                ? intl.formatMessage(messages.saved)
                : isSavingSource
                  ? intl.formatMessage(messages.saving)
                  : intl.formatMessage(messages.saveToSource)}
            </ToolbarButton>
          </ToolbarGroup>
        ) : null,
      ],
    }),
    [
      additionalActions,
      canRedo,
      canSaveToSource,
      canUndo,
      downloadSuccess,
      handleDownload,
      handleRedo,
      handleReturn,
      handleSaveSource,
      handleSend,
      handleUndo,
      isExporting,
      isSavingSource,
      issuesControl,
      isSending,
      offersPreview,
      previewGroup,
      returnLabel,
      sendSuccess,
      showHistoryActions,
      sourceSaveSuccess,
      intl,
    ],
  );

  useActionToolbar(toolbarProps);

  return null;
};

export default ProjectActions;
