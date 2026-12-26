import { createElement, useCallback, useState } from 'react';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { AppErrorMessage, AppMessage } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import {
  DownloadRefusalMessage,
  DownloadRefusalTitle,
} from '~/components/DefaultLanguageTextAlert';
import {
  DownloadRefusedError,
  UnresolvedAssetsError,
} from '~/utils/bundleProtocol';
import { beginExport } from '~/utils/criticalOperation';
import { reportError } from '~/utils/reportError';

import { libraryMessages } from './libraryMessages';
import type { ResolveFocus } from './ProtocolRow';

const messages = defineMessages({
  someAssetsCouldNotBeIncluded: {
    id: 'architect.home.libraryPanel.someAssetsCouldNotBeIncluded',
    defaultMessage: 'Some resources could not be read',
    description:
      'Title of the dialog shown when downloading a protocol is stopped because some of its uploaded resource files could not be read.',
  },
  wasDownloadedButThese: {
    id: 'architect.home.libraryPanel.wasDownloadedButThese',
    defaultMessage:
      'These resources could not be read, so "{value1}" was not downloaded: {assetList}. Open the protocol and add the files again in Resources, then download it.',
    description:
      'Body of the dialog shown when downloading a protocol is stopped because some resource files could not be read. value1 is the protocol name; assetList is the list of unreadable resource files.',
  },
  downloadFailed: {
    id: 'architect.home.libraryPanel.downloadFailed',
    defaultMessage: 'Download failed',
    description:
      'Title of the error dialog shown when downloading a protocol as a file fails.',
  },
  couldNotBeDownloaded: {
    id: 'architect.home.libraryPanel.couldNotBeDownloaded',
    defaultMessage: '"{value1}" could not be downloaded.',
    description:
      'Body of the error dialog shown when downloading a protocol fails. value1 is the protocol name.',
  },
});

type DownloadRequest = {
  /** The row's key in the list, which marks it as downloading. */
  key: string;
  name: string;
  download: () => Promise<void>;
};

/** Downloads a protocol of the library, and says so when that fails. */
export const useProtocolDownload = () => {
  const { openDialog } = useDialog();
  const [downloadingKeys, setDownloadingKeys] = useState<ReadonlySet<string>>(
    new Set(),
  );
  const downloadProtocol = useCallback(
    async (
      { key, name, download }: DownloadRequest,
      resolveFocus: ResolveFocus,
    ) => {
      setDownloadingKeys((prev) => new Set(prev).add(key));
      // Marked as an export, like the editor's, so leaving for Architect 8 or
      // a service-worker update reload waits for it rather than ending the
      // page under a zip still being generated. The row menu stays usable
      // while it runs, so "Open in Architect 8" can be chosen meanwhile.
      const finishExport = beginExport();
      try {
        await download();
      } catch (error) {
        // Nor one no host would import: its finish stage has no heading or
        // text in its default language, or two labels read the same.
        if (error instanceof DownloadRefusedError) {
          void openDialog({
            type: 'acknowledge',
            intent: 'destructive',
            title: createElement(DownloadRefusalTitle),
            description: createElement(DownloadRefusalMessage, {
              problem: error.problem,
            }),
            actions: {
              primary: {
                label: createElement(AppMessage, {
                  message: libraryMessages.oK,
                }),
                value: true,
              },
            },
            finalFocus: resolveFocus,
          });
          return;
        }
        // A protocol whose resources cannot all be read is not written at all:
        // omitting them would produce a file whose stages reference resources
        // the manifest no longer lists, which no version of Architect can
        // open. Named so the researcher knows what to restore.
        if (error instanceof UnresolvedAssetsError) {
          void openDialog({
            type: 'acknowledge',
            intent: 'destructive',
            title: createElement(AppMessage, {
              message: messages.someAssetsCouldNotBeIncluded,
            }),
            description: createElement(AppErrorMessage, {
              error: createMessageError(messages.wasDownloadedButThese, {
                value1: name,
                assetList: { list: error.assetNames },
              }),
            }),
            actions: {
              primary: {
                label: createElement(AppMessage, {
                  message: libraryMessages.oK,
                }),
                value: true,
              },
            },
            finalFocus: resolveFocus,
          });
          return;
        }
        // Surface bundling/download failures instead of letting the promise
        // reject unhandled with no feedback. Not awaited so the spinner clears
        // immediately rather than waiting for the user to dismiss the dialog.
        reportError(error);
        void openDialog({
          type: 'acknowledge',
          intent: 'destructive',
          title: createElement(AppMessage, {
            message: messages.downloadFailed,
          }),
          description: createElement(AppMessage, {
            message: messages.couldNotBeDownloaded,
            values: {
              value1: name,
            },
          }),
          actions: {
            primary: {
              label: createElement(AppMessage, { message: libraryMessages.oK }),
              value: true,
            },
          },
          finalFocus: resolveFocus,
        });
      } finally {
        finishExport();
        setDownloadingKeys((prev) => {
          const next = new Set(prev);
          next.delete(key);
          return next;
        });
      }
    },
    [openDialog],
  );

  return { downloadProtocol, downloadingKeys };
};
