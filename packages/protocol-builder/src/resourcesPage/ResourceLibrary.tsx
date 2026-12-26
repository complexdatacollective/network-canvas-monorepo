import {
  createElement,
  type ReactNode,
  useCallback,
  useRef,
  useState,
} from 'react';

import { commonMessages } from '@codaco/app-i18n/common';
import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { useDialogSession } from '@codaco/fresco-ui/dialogs/useDialogSession';
import Section from '@codaco/fresco-ui/Section';
import {
  assetIndexOf,
  buildSearch,
} from '@codaco/protocol-builder-core/derived/indexes';
import { getAccepts } from '@codaco/protocol-builder-core/resources/importAsset';

import { codebookRefusalMessage } from '../codebook/compoundFailureCopy.ts';
import type { UndoScope } from '../codebookPage/useCodebookDeletion.tsx';
import {
  useEditorHost,
  useEditorProtocol,
  useEditorReadOnly,
} from '../host/EditorHostProvider.tsx';
import { warnAboutDuplicateRows } from './duplicateRowsWarning.tsx';
import ResourceImport from './ResourceImport.tsx';
import ResourceList from './ResourceList.tsx';
import ResourcePreviewDialog from './ResourcePreviewDialog.tsx';
import { useImportUnavailable } from './useImportUnavailable.ts';
import { useResourceDownload } from './useResourceDownload.tsx';

const messages = defineMessages({
  cannotDeleteResource: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.cannotDeleteResource',
    defaultMessage: 'Cannot delete resource',
    description:
      'Title of the dialog shown when the researcher tries to delete an uploaded resource (file) that a stage in the protocol still uses.',
  },
  cannotDeleteThisResourceBecauseIt: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.cannotDeleteThisResourceBecauseIt',
    defaultMessage:
      'Cannot delete this resource because it is used within your interview. Remove any uses of the resource, and try again.',
    description:
      'Body of the dialog explaining that a resource used by a stage cannot be deleted until its uses are removed.',
  },
  oK: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.oK',
    defaultMessage: 'OK',
    description:
      'Button that dismisses an informational or error dialog in the resource library.',
  },
  deleteResource: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.deleteResource',
    defaultMessage: 'Delete Resource?',
    description:
      'Title of the dialog that asks the researcher to confirm deleting an uploaded resource (file) from the protocol.',
  },
  areYouSureYouWantTo: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.areYouSureYouWantTo',
    defaultMessage:
      'Are you sure you want to delete this resource? You can restore it with Undo while this protocol remains open.',
    description:
      'Body of the confirmation dialog for deleting a resource. Reassures the researcher that Undo can restore the resource while the protocol stays open.',
  },
  areYouSureYouWantToWhileEditing: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.areYouSureYouWantToWhileEditing',
    defaultMessage:
      'Are you sure you want to delete this resource? You can restore it with Undo until you stop editing this protocol.',
    description:
      'Body of the confirmation dialog for deleting a resource. Says that Undo can restore the resource until the researcher stops editing the protocol.',
  },
  couldNotAddTheFile: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.couldNotAddTheFile',
    defaultMessage: 'Could not add the file',
    description:
      'Title of the error dialog shown when the file the researcher chose to replace a missing resource file could not be added.',
  },
  deleteResourcea742f: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.deleteResourcea742f',
    defaultMessage: 'Delete Resource',
    description:
      'Label of the destructive button that confirms deleting a resource, in the delete confirmation dialog.',
  },
  importResource: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.importResource',
    defaultMessage: 'Import resource',
    description:
      'Heading of the section of the resource library where the researcher uploads a new resource (image, video, audio, network data, GeoJSON or API key).',
  },
  addANewResourceToThis: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.addANewResourceToThis',
    defaultMessage: 'Add a new resource to this protocol.',
    description:
      'Hint under the Import resource section heading, saying that a new resource (an uploaded file or API key) can be added to the protocol here.',
  },
  resourceLibrary: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.resourceLibrary',
    defaultMessage: 'Resource library',
    description:
      'Heading of the section listing all resources (uploaded files and API keys) stored in the protocol.',
  },
  browseAndManageResourcesStoredIn: {
    id: 'protocolBuilder.assetBrowser.assetBrowser.browseAndManageResourcesStoredIn',
    defaultMessage: 'Browse and manage resources stored in this protocol.',
    description:
      'Hint under the Resource library section heading, saying that the researcher can browse, preview, download and delete the resources stored in the protocol.',
  },
});

const CONFIRMATIONS = {
  whileOpen: messages.areYouSureYouWantTo,
  whileEditing: messages.areYouSureYouWantToWhileEditing,
} as const;

/** Adds, shows, downloads, repairs and deletes the resources of the protocol. */
export default function ResourceLibrary({
  undoScope,
  linkedId,
  onLinkClosed,
}: Readonly<{
  undoScope: UndoScope;
  linkedId?: string;
  onLinkClosed?: () => void;
}>) {
  const intl = useAppIntl();
  const { protocol, resources } = useEditorHost();
  const { confirm, openDialog } = useDialog();
  const readOnly = useEditorReadOnly();
  const unavailable = useImportUnavailable();
  const handleDownload = useResourceDownload();
  const {
    session: preview,
    openSession: openPreview,
    closeSession: closePreview,
    onSessionExited: onPreviewExited,
  } = useDialogSession<{ id: string }>();
  const [followedId, setFollowedId] = useState<string>();
  const linkedExists = useEditorProtocol(
    ({ assetManifest = {} }) =>
      linkedId !== undefined && Object.hasOwn(assetManifest, linkedId),
  );
  if (linkedId !== followedId) {
    setFollowedId(linkedId);
    if (linkedId !== undefined && linkedExists) openPreview({ id: linkedId });
  }
  const listRef = useRef<HTMLDivElement | null>(null);

  // Supplying a file for a resource that the protocol file did not contain. The
  // picker is one hidden input reused by every card, with the id it was opened
  // for: the alternative is an input per card, most of which can never be used.
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const replacingType = useEditorProtocol(({ assetManifest = {} }) =>
    replacingId === null ? undefined : assetManifest[replacingId]?.type,
  );

  const handleReplace = useCallback((id: string) => {
    setReplacingId(id);
    // The input's `accept` is derived from the resource being replaced, so it
    // has to be rendered with that id before the picker opens.
    queueMicrotask(() => replaceInputRef.current?.click());
  }, []);

  const acknowledge = useCallback(
    (
      intent: 'info' | 'destructive',
      title: typeof messages.cannotDeleteResource,
      description: ReactNode,
    ) =>
      void openDialog({
        type: 'acknowledge',
        intent,
        title: createElement(AppMessage, { message: title }),
        description,
        actions: {
          primary: {
            label: createElement(AppMessage, { message: messages.oK }),
            value: true,
          },
        },
      }),
    [openDialog],
  );

  const handleReplaceFileChosen = async (file: File | undefined) => {
    setReplacingId(null);
    // A picker opened before the protocol went read-only is still open, and
    // disabling its input does not close it.
    if (readOnly || unavailable !== null || !file || replacingId === null) {
      return;
    }

    const outcome = await resources.replaceFile({
      resourceId: replacingId,
      file,
      mode: 'repairMissing',
    });
    if (outcome.status === 'failed') {
      acknowledge(
        'destructive',
        messages.couldNotAddTheFile,
        outcome.failure.message,
      );
      return;
    }
    // The resource being repaired may already be in use, and Fresco drops
    // duplicate rows when it runs the roster.
    warnAboutDuplicateRows(openDialog, {
      fileName: file.name,
      duplicateRows: outcome.duplicateRows,
    });
  };

  const handleDelete = useCallback(
    (id: string) => {
      const inUse = () =>
        buildSearch([assetIndexOf(protocol.getSnapshot().protocol)]).has(id);
      const exists = () =>
        Object.hasOwn(protocol.getSnapshot().protocol.assetManifest ?? {}, id);

      if (inUse()) {
        acknowledge(
          'info',
          messages.cannotDeleteResource,
          createElement(AppMessage, {
            message: messages.cannotDeleteThisResourceBecauseIt,
          }),
        );
        return;
      }

      void confirm({
        title: createElement(AppMessage, { message: messages.deleteResource }),
        description: createElement(AppMessage, {
          message: CONFIRMATIONS[undoScope],
        }),
        confirmLabel: createElement(AppMessage, {
          message: messages.deleteResourcea742f,
        }),
        cancelLabel: createElement(AppMessage, {
          message: commonMessages.cancel,
        }),
        intent: 'destructive',
        // The menu that asked goes with the card, so focus moves to the list.
        finalFocus: () =>
          exists()
            ? null
            : (listRef.current?.querySelector<HTMLElement>('[role="grid"]') ??
              null),
        // The dialog stays open and shows the message of an `Error`.
        onConfirm: async () => {
          // A stage may have started to use it since the question was asked.
          if (inUse()) {
            throw new Error(
              createMessageError(messages.cannotDeleteThisResourceBecauseIt),
            );
          }
          const outcome = await resources.remove(id);
          if (outcome.status !== 'saved' && exists()) {
            throw new Error(codebookRefusalMessage({ kind: 'unexplained' }));
          }
        },
      });
    },
    [acknowledge, confirm, protocol, resources, undoScope],
  );

  return (
    <>
      <Section
        title={intl.formatMessage(messages.importResource)}
        description={intl.formatMessage(messages.addANewResourceToThis)}
      >
        <ResourceImport />
      </Section>
      <Section
        title={intl.formatMessage(messages.resourceLibrary)}
        description={intl.formatMessage(
          messages.browseAndManageResourcesStoredIn,
        )}
      >
        <ResourceList
          rootRef={listRef}
          onPreview={(id) => openPreview({ id })}
          onDownload={handleDownload}
          onDelete={handleDelete}
          onReplace={handleReplace}
        />
      </Section>
      <input
        ref={replaceInputRef}
        type="file"
        hidden
        disabled={readOnly || unavailable !== null}
        aria-label="Choose the missing file for this resource"
        lang="en"
        accept={
          replacingType !== undefined && replacingType !== 'apikey'
            ? getAccepts(replacingType).join(',')
            : undefined
        }
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so choosing the same file twice still fires a change.
          event.target.value = '';
          void handleReplaceFileChosen(file);
        }}
      />
      {preview !== null && (
        <ResourcePreviewDialog
          open={preview.open}
          id={preview.id}
          onExitComplete={onPreviewExited}
          onDownload={handleDownload}
          onClose={() => {
            closePreview();
            if (preview.id === linkedId) onLinkClosed?.();
          }}
        />
      )}
    </>
  );
}
