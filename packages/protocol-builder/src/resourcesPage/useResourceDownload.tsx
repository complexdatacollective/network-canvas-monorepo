import { createElement, useCallback } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { displayAssetManifestOf } from '@codaco/protocol-builder-core/derived/assets';

import { useEditorHost } from '../host/EditorHostProvider.tsx';

const messages = defineMessages({
  downloadFailed: {
    id: 'protocolBuilder.assetBrowser.useExternalDataDownload.downloadFailed',
    defaultMessage: 'Download failed',
    description:
      'Title of the error dialog shown when downloading a resource file from the resource library fails.',
  },
  couldNotBeDownloaded: {
    id: 'protocolBuilder.assetBrowser.useExternalDataDownload.couldNotBeDownloaded',
    defaultMessage: '"{value1}" could not be downloaded.',
    description:
      'Body of the error dialog shown when a resource download fails. value1 is the name of the resource; it appears in quotation marks.',
  },
  oK: {
    id: 'protocolBuilder.assetBrowser.useExternalDataDownload.oK',
    defaultMessage: 'OK',
    description: 'Button that dismisses the download-failed error dialog.',
  },
});

/** Downloads the file of a resource, under the name that its card shows. */
export const useResourceDownload = () => {
  const { protocol, resources, reportError } = useEditorHost();
  const { openDialog } = useDialog();

  return useCallback(
    async (id: string) => {
      const manifest = displayAssetManifestOf(protocol.getSnapshot().protocol);
      const name = manifest[id]?.name ?? 'download';

      try {
        const file = await resources.readBlob(id);
        if (file === null) return;

        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
      } catch (error) {
        reportError(error, 'downloadResource');
        void openDialog({
          type: 'acknowledge',
          intent: 'destructive',
          title: createElement(AppMessage, {
            message: messages.downloadFailed,
          }),
          description: createElement(AppMessage, {
            message: messages.couldNotBeDownloaded,
            values: { value1: name },
          }),
          actions: {
            primary: {
              label: createElement(AppMessage, { message: messages.oK }),
              value: true,
            },
          },
        });
      }
    },
    [openDialog, protocol, reportError, resources],
  );
};
