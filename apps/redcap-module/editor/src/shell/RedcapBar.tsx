import {
  ArrowLeftToLine,
  Check,
  CircleAlert,
  Cloud,
  CloudOff,
  Download,
  FileDown,
  FileUp,
  LoaderCircle,
  Package,
  Send,
} from 'lucide-react';
import { useCallback, useRef, useState, useSyncExternalStore } from 'react';

import { Alert } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';

import type { RedcapEditor } from '../host/client.ts';
import { replaceWorkingCopy } from '../host/importProtocol.ts';
import { downloadDictionary } from '../redcap/compare.ts';
import { enterDraftMode } from '../redcap/draftMode.ts';
import { fromNetcanvas } from '../redcap/openFile.ts';
import { parentHost } from '../redcap/parentFrame.ts';
import StatusDetails, { time } from '../redcap/StatusDetails.tsx';
import { useRedcapEditor, useRedcapProject } from './editorContext.ts';

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

async function whenSaved(
  editor: Pick<RedcapEditor, 'project' | 'settled'>,
): Promise<void> {
  await editor.settled();
  const { project } = editor;
  await new Promise<void>((resolve, reject) => {
    const check = () => {
      const state = project.getState();
      if (state.saving) return false;
      if (state.conflict)
        reject(new Error('the protocol was saved in another window.'));
      else if (state.error !== '') reject(new Error(state.error));
      else resolve();
      return true;
    };
    if (check()) return;
    const unsubscribe = project.subscribe(() => {
      if (check()) unsubscribe();
    });
  });
}

function SaveState() {
  const state = useRedcapProject();
  const { resources } = useRedcapEditor();
  const uploadNote = useSyncExternalStore(
    resources.subscribe,
    () => resources.uploadNote,
  );
  let icon = <Cloud className="size-4 shrink-0" aria-hidden />;
  let label = state.status?.saved
    ? `Saved to REDCap at ${time(state.status.saved.at)}`
    : 'Saved to REDCap';
  if (state.conflict) {
    icon = <CloudOff className="size-4 shrink-0" aria-hidden />;
    label = 'Out of date';
  } else if (state.error !== '') {
    icon = <CircleAlert className="size-4 shrink-0" aria-hidden />;
    label = `Not saved: ${state.error}`;
  } else if (state.saving) {
    icon = (
      <LoaderCircle
        className="size-4 shrink-0 motion-safe:animate-spin"
        aria-hidden
      />
    );
    label = uploadNote === '' ? 'Saving to REDCap…' : uploadNote;
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 text-sm font-semibold"
      role="status"
      data-nc="saved"
      data-label={label}
    >
      {icon}
      {label}
    </span>
  );
}

export default function RedcapBar({ unsaved }: Readonly<{ unsaved: boolean }>) {
  const editor = useRedcapEditor();
  const { project } = editor;
  const state = useRedcapProject();
  const { openDialog } = useDialog();
  const [publishing, setPublishing] = useState(false);
  const [publishNote, setPublishNote] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [note, setNote] = useState('');
  const [enteringDraft, setEnteringDraft] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const status = state.status;
  const saved = useCallback(() => project.saved(), [project]);

  const publish = useCallback(async () => {
    if (publishing) return;
    setPublishing(true);
    setPublishNote('');
    try {
      await whenSaved(editor);
      await project.publish();
    } catch (error) {
      setPublishNote(errorText(error));
    } finally {
      setPublishing(false);
    }
  }, [editor, project, publishing]);

  const onEnterDraftMode = useCallback(
    async () => project.setStatus(await enterDraftMode()),
    [project],
  );

  const run = async (action: () => Promise<void>) => {
    setNote('');
    try {
      await action();
    } catch (error) {
      setNote(errorText(error));
    }
  };

  const leave = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await whenSaved(editor);
    } catch (error) {
      setNote(
        `Your changes could not be saved, so the editor stays open. Not saved: ${errorText(error)}`,
      );
      return;
    } finally {
      setLeaving(false);
    }
    window.parent.location.href = parentHost().ctx.urls.home;
  };

  const downloadNetcanvas = async () => {
    const manifest = project.saved().protocol?.assetManifest ?? {};
    const hasApiKeys = Object.values(manifest).some(
      (asset) => asset.type === 'apikey',
    );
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
  };

  const chooseImport = () => {
    if (!unsaved) {
      fileInput.current?.click();
      return;
    }
    void openDialog({
      type: 'acknowledge',
      intent: 'warning',
      title: 'Save or discard your changes first',
      description:
        'Some changes in the editor have not been saved. Save or discard them before importing a protocol file.',
      actions: { primary: { label: 'OK', value: true } },
    });
  };

  const importFile = async (file: File) => {
    setImporting(true);
    try {
      const name = file.name.replace(/\.netcanvas$/i, '');
      const opened = await fromNetcanvas(
        new Uint8Array(await file.arrayBuffer()),
        name,
      );
      const inProduction = status?.projectStatus === 1;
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
      await whenSaved(editor);
      await replaceWorkingCopy(editor, opened);
      window.location.reload();
    } catch (error) {
      void openDialog({
        type: 'acknowledge',
        intent: 'destructive',
        title: 'The protocol file could not be imported',
        description: errorText(error),
        actions: { primary: { label: 'OK', value: true } },
      });
    } finally {
      setImporting(false);
    }
  };

  const published = status?.published ?? null;
  const upToDate = Boolean(status?.upToDate);
  const canPublish =
    status !== null &&
    status.canPublish &&
    !upToDate &&
    !publishing &&
    !state.conflict &&
    !state.saving;
  const needsDraftMode =
    status !== null &&
    status.projectStatus === 1 &&
    status.draftMode === 0 &&
    status.pending &&
    status.draftWrites &&
    !state.conflict;
  const publishLabel = publishing
    ? 'Publishing…'
    : upToDate && published
      ? `Published: version ${published.version}`
      : status?.projectStatus === 0 && state.saving
        ? 'Saving…'
        : 'Publish for interviews';

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <StatusDetails
          status={status}
          saved={saved}
          publishing={publishing}
          publishNote={publishNote}
          onPublish={() => void publish()}
          onEnterDraftMode={onEnterDraftMode}
        />
        <SaveState />
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="text"
            icon={
              leaving ? (
                <LoaderCircle className="motion-safe:animate-spin" />
              ) : (
                <ArrowLeftToLine className="rtl:rotate-180" />
              )
            }
            aria-disabled={leaving}
            data-nc-action="back"
            onClick={() => void leave()}
          >
            {leaving ? 'Saving…' : 'Back to the REDCap project'}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  size="sm"
                  variant="dashed"
                  icon={
                    importing ? (
                      <LoaderCircle className="motion-safe:animate-spin" />
                    ) : (
                      <Package />
                    )
                  }
                  aria-disabled={importing}
                  data-nc-action="file-menu"
                />
              }
            >
              {importing ? 'Importing…' : 'Protocol file'}
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem
                icon={<Download />}
                disabled={!published}
                data-nc-action="download-netcanvas"
                onClick={() => void run(downloadNetcanvas)}
              >
                {published
                  ? `Download the published protocol, version ${published.version} (.netcanvas)`
                  : 'Download the published protocol (nothing is published yet)'}
              </DropdownMenuItem>
              <DropdownMenuItem
                icon={<FileDown />}
                data-nc-action="download-dictionary-menu"
                onClick={() =>
                  void run(() =>
                    downloadDictionary(project.saved(), parentHost().ctx.title),
                  )
                }
              >
                Download the data dictionary (CSV)
              </DropdownMenuItem>
              {!state.conflict && (
                <DropdownMenuItem
                  icon={<FileUp />}
                  disabled={importing}
                  data-nc-action="import-netcanvas"
                  onClick={chooseImport}
                >
                  Import a protocol file (.netcanvas)…
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          <input
            ref={fileInput}
            type="file"
            accept=".netcanvas"
            className="hidden"
            data-nc="import-input"
            aria-hidden
            tabIndex={-1}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void importFile(file);
            }}
          />
          {needsDraftMode && (
            <Button
              size="sm"
              color="warning"
              aria-disabled={enteringDraft}
              data-nc-action="enter-draft-bar"
              onClick={() => {
                if (enteringDraft) return;
                setEnteringDraft(true);
                void run(onEnterDraftMode).finally(() =>
                  setEnteringDraft(false),
                );
              }}
            >
              Enter Draft Mode and write the changes
            </Button>
          )}
          <Button
            size="sm"
            color="success"
            icon={
              publishing ? (
                <LoaderCircle className="motion-safe:animate-spin" />
              ) : upToDate ? (
                <Check />
              ) : (
                <Send />
              )
            }
            disabled={!canPublish}
            data-nc-action="publish"
            onClick={() => void publish()}
          >
            {publishLabel}
          </Button>
        </div>
      </div>
      {status?.publishError != null &&
        status.publishError.revision === status.revision && (
          <Alert variant="destructive" data-nc="publish-error">
            {`Publishing failed: ${status.publishError.error}`}
          </Alert>
        )}
      {publishNote !== '' && (
        <Alert variant="destructive">{`Not published: ${publishNote}`}</Alert>
      )}
      {status?.sync?.outcome === 'error' && (
        <Alert variant="destructive">
          {`REDCap's fields could not be brought in line with the protocol: ${status.sync.error ?? 'unknown error'}`}
        </Alert>
      )}
      {state.conflict && (
        <Alert variant="warning" data-nc="conflict">
          <span>
            The protocol was saved in another window, so this window can no
            longer change it. Reload the page to continue with the saved
            version.{' '}
          </span>
          <Button size="sm" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </Alert>
      )}
      {note !== '' && <Alert variant="destructive">{note}</Alert>}
    </div>
  );
}
