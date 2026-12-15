/*
 * REDCap build: replaces apps/architect's ProjectActions, the toolbar at the
 * foot of the protocol pages (architect/vite.config.ts swaps the module).
 * Differences from Architect's own toolbar:
 * - "Return to Start Screen" becomes "Back to the REDCap project";
 * - "Export" becomes a "Protocol file" menu: download the published protocol
 *   as a .netcanvas file, which REDCap puts together from its stored copy
 *   (for backups, the Protocol Gallery or Interviewer), import
 *   a .netcanvas file in place of the protocol, and download the project's
 *   data dictionary;
 * - "Publish" (with the version that interviews use) takes Export's place as
 *   the main action;
 * - actions that depend on Architect's own website are not offered: Send to
 *   Interviewer and the automated protocol review. Save-to-source exists only
 *   in developer builds of Architect and is not offered either.
 */
import {
  ArrowLeftToLine,
  Check,
  Download,
  FileDown,
  FileUp,
  LoaderCircle,
  Package,
  Send,
} from 'lucide-react';
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import { useLocation } from 'wouter';

import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { DropdownMenuItem } from '@codaco/fresco-ui/DropdownMenu';
import {
  ToolbarButton,
  ToolbarGroup,
  ToolbarMenu,
  ToolbarSeparator,
} from '@codaco/fresco-ui/SegmentedToolbar';
import { useActionToolbar } from '~/components/ProjectNav/ActionToolbar';
import { HistoryToolbarControls } from '~/components/ProjectNav/historyToolbarItems';
import { useAppSelector } from '~/ducks/hooks';
import { useProtocolUndoRedo } from '~/hooks/useProtocolUndoRedo';
import { useSingleFlight } from '~/hooks/useSingleFlight';
import { getAssetManifest } from '~/selectors/protocol';

import { parentHost } from '../host';
import { fromNetcanvas } from '../openFile';
import { publish, replaceWorkingCopy, saveAndLeave } from '../sync';
import { downloadDictionary } from './compare';
import { useSyncState } from './useSyncState';

export type ProjectActionsMode = 'authoring' | 'report' | 'locked';

type ProjectActionsProps = {
  additionalActions?: ReactNode;
  mode?: ProjectActionsMode;
};

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

const ProjectActions = ({
  additionalActions,
  mode = 'authoring',
}: ProjectActionsProps) => {
  const { openDialog } = useDialog();
  const sync = useSyncState();
  const {
    canUndo,
    canRedo,
    undo: scopedUndo,
    redo: scopedRedo,
  } = useProtocolUndoRedo();
  const [location, setLocation] = useLocation();
  const fileInput = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const inProduction = sync?.status?.projectStatus === 1;
  const assetManifest = useAppSelector(getAssetManifest);
  const hasApiKeys = Object.values(assetManifest ?? {}).some(
    (asset) => asset?.type === 'apikey',
  );

  // The Summary page's Print action is kept; the automated protocol review,
  // which the other pages offer here, needs a service on Architect's website.
  const extraActions =
    location === '/protocol/summary' ? additionalActions : null;
  const returnsToTimeline = [
    '/protocol/assets',
    '/protocol/codebook',
    '/protocol/experiments',
    '/protocol/localization',
    '/protocol/summary',
  ].includes(location);
  const showError = useCallback(
    (title: string, error: unknown) =>
      void openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title,
        description: errorText(error),
        actions: { primary: { label: 'OK', value: true } },
      }),
    [openDialog],
  );

  // Leaving Architect: every change is saved first, because Architect
  // loads the protocol from REDCap's copy when it is opened again.
  const [leaving, setLeaving] = useState(false);
  const runLeave = useCallback(async () => {
    setLeaving(true);
    try {
      await saveAndLeave(parentHost().ctx.urls.home);
    } catch (error) {
      setLeaving(false);
      showError(
        'Your changes could not be saved',
        `Architect stays open so that your changes are not lost. Not saved: ${errorText(error)}`,
      );
    }
  }, [showError]);
  const leave = useSingleFlight(runLeave);
  const handleReturn = useCallback(() => {
    if (returnsToTimeline) setLocation('/protocol');
    else void leave();
  }, [leave, returnsToTimeline, setLocation]);

  // The published protocol, put together by REDCap from its stored copy
  // (pages/resource.php?netcanvas=1): the version that interviews use.
  // API keys are left out unless the designer chooses to include them
  // (&keys=1); REDCap stores them encrypted (SecretTrait.php).
  const handleDownload = useCallback(async () => {
    let withKeys = false;
    if (hasApiKeys) {
      const choice = await openDialog({
        type: 'choice',
        intent: 'default',
        title: 'Include the API keys in the file?',
        description:
          'This protocol contains API keys, such as the Mapbox token used by map stages. REDCap stores them encrypted, but anyone who has a file that includes them can read them. If you leave them out, the file contains a note in place of each key, and the keys must be entered again after the file is imported.',
        actions: {
          primary: { label: 'Leave the keys out', value: 'without' },
          secondary: { label: 'Include the keys', value: 'with' },
          cancel: { label: 'Cancel', value: null },
        },
      });
      if (choice !== 'without' && choice !== 'with') return;
      withKeys = choice === 'with';
    }
    const link = document.createElement('a');
    link.href = `${parentHost().ctx.urls.netcanvas}${withKeys ? '&keys=1' : ''}`;
    link.download = '';
    link.click();
  }, [hasApiKeys, openDialog]);

  const runDictionary = useCallback(async () => {
    try {
      await downloadDictionary(parentHost().ctx.title);
    } catch (error) {
      showError('The data dictionary could not be downloaded', error);
    }
  }, [showError]);
  const handleDictionary = useSingleFlight(runDictionary);

  const handleImportFile = useCallback(
    async (file: File) => {
      setImporting(true);
      try {
        const name = file.name.replace(/\.netcanvas$/i, '');
        const opened = await fromNetcanvas(
          new Uint8Array(await file.arrayBuffer()),
          name,
        );
        const confirmed = await openDialog({
          type: 'choice',
          intent: 'warning',
          title: 'Replace the protocol?',
          description: `The protocol in this REDCap project will be replaced by "${opened.protocol.name}" from the file ${file.name}. REDCap's fields are then changed to match it, as for any change that you save${inProduction ? ' (in production, through Draft Mode)' : ''}. This cannot be undone. To keep a copy of the current protocol, download it first.`,
          actions: {
            primary: { label: 'Replace the protocol', value: true },
            cancel: { label: 'Cancel', value: false },
          },
        });
        if (confirmed !== true) return;
        await replaceWorkingCopy(opened.protocol, opened.assets);
      } catch (error) {
        showError('The protocol file could not be imported', error);
      } finally {
        setImporting(false);
      }
    },
    [inProduction, openDialog, showError],
  );

  const status = sync?.status ?? null;
  const published = status?.published ?? null;
  const upToDate = Boolean(status?.upToDate);
  const publishing = Boolean(sync?.publishing);
  const busySaving = Boolean(sync?.saving || sync?.queued);
  const canPublish =
    Boolean(status?.canPublish) && !upToDate && !publishing && !sync?.conflict;
  const publishLabel = publishing
    ? 'Publishing…'
    : upToDate && published
      ? `Published: version ${published.version}`
      : status?.projectStatus === 0 && busySaving
        ? 'Saving…'
        : 'Publish';

  const runPublish = useCallback(async () => {
    await publish();
  }, []);
  const handlePublish = useSingleFlight(runPublish);

  const canRecoverHistory = mode !== 'locked';
  const showHistoryActions = canRecoverHistory && (canUndo || canRedo);

  const toolbarProps = useMemo(
    () => ({
      leadingActions: showHistoryActions ? (
        <HistoryToolbarControls
          key="history-controls"
          canUndo={canUndo}
          canRedo={canRedo}
          onUndo={scopedUndo}
          onRedo={scopedRedo}
        />
      ) : undefined,
      children: [
        <ToolbarGroup key="project-navigation" aria-label="Navigation actions">
          <ToolbarButton
            icon={
              leaving ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <ArrowLeftToLine className="rtl:rotate-180" />
              )
            }
            onClick={handleReturn}
            disabled={leaving}
            data-nc-action="back"
          >
            {returnsToTimeline
              ? 'Return to Stages'
              : leaving
                ? 'Saving…'
                : 'Back to the REDCap project'}
          </ToolbarButton>
        </ToolbarGroup>,
        <ToolbarSeparator key="project-navigation-separator" />,
        extraActions ? (
          <ToolbarGroup key="additional" aria-label="Additional actions">
            {extraActions}
          </ToolbarGroup>
        ) : null,
        extraActions ? <ToolbarSeparator key="additional-separator" /> : null,
        <ToolbarGroup key="file" aria-label="Protocol file actions">
          <ToolbarMenu
            trigger={
              <ToolbarButton
                icon={
                  importing ? (
                    <LoaderCircle className="animate-spin" />
                  ) : (
                    <Package />
                  )
                }
                disabled={importing}
                data-nc-action="file-menu"
              >
                {importing ? 'Importing…' : 'Protocol file'}
              </ToolbarButton>
            }
          >
            <DropdownMenuItem
              icon={<Download />}
              onClick={() => void handleDownload()}
              data-nc-action="download-netcanvas"
              disabled={!published}
              title={
                published
                  ? `Version ${published.version}: the version that interviews use.`
                  : 'Nothing has been published yet.'
              }
            >
              Download the published protocol (.netcanvas)
            </DropdownMenuItem>
            {mode !== 'locked' && (
              <DropdownMenuItem
                icon={<FileUp />}
                onClick={() => fileInput.current?.click()}
              >
                Import a protocol file (.netcanvas)…
              </DropdownMenuItem>
            )}
            <DropdownMenuItem icon={<FileDown />} onClick={handleDictionary}>
              Download the data dictionary (CSV)
            </DropdownMenuItem>
          </ToolbarMenu>
        </ToolbarGroup>,
        <ToolbarSeparator key="file-separator" />,
        <ToolbarGroup key="publish" aria-label="Publish actions">
          {/* Publish stays last: it is the action an overflowing toolbar
              keeps in view. */}
          <ToolbarButton
            icon={
              publishing ? (
                <LoaderCircle className="animate-spin" />
              ) : upToDate ? (
                <Check />
              ) : (
                <Send />
              )
            }
            variant="default"
            className="bg-sea-green text-white"
            disabled={!canPublish}
            onClick={handlePublish}
            data-nc-action="publish"
            title={
              upToDate
                ? 'Interviews use the latest saved version of the protocol.'
                : (status?.publishBlocked ??
                  'Make the latest saved version the one that interviews use.')
            }
          >
            {publishLabel}
          </ToolbarButton>
        </ToolbarGroup>,
      ],
    }),
    [
      canPublish,
      canRedo,
      canUndo,
      extraActions,
      handleDictionary,
      handleDownload,
      handlePublish,
      handleReturn,
      importing,
      leaving,
      mode,
      publishLabel,
      published,
      publishing,
      returnsToTimeline,
      scopedRedo,
      scopedUndo,
      showHistoryActions,
      status?.publishBlocked,
      upToDate,
    ],
  );

  useActionToolbar(toolbarProps);

  return (
    <input
      ref={fileInput}
      type="file"
      accept=".netcanvas"
      className="hidden"
      data-nc="import-input"
      aria-hidden
      tabIndex={-1}
      onChange={(e) => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.value = '';
        if (file) void handleImportFile(file);
      }}
    />
  );
};

export default ProjectActions;
