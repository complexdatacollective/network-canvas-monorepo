'use client';

import { useCallback } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import { saveBlob } from '@codaco/fresco-ui/utils/saveBlob';
import {
  UnresolvedAssetsError,
  zipProtocol,
} from '@codaco/protocol-builder-core/download/bundleProtocol';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import type { CurrentProtocol } from '@codaco/protocol-validation';

const messages = defineMessages({
  fileType: {
    id: 'fresco.useDownloadCopy.fileType',
    defaultMessage: 'Network Canvas protocol',
    description:
      'Name of the kind of file, shown in the window of the operating system in which a person chooses where to save a copy of a protocol.',
  },
  title: {
    id: 'fresco.useDownloadCopy.title',
    defaultMessage: 'Some files are not available',
    description:
      'Title of the dialog shown when a copy of a protocol is downloaded and the images, videos or other files of the protocol cannot be read.',
  },
  description: {
    id: 'fresco.useDownloadCopy.description',
    defaultMessage:
      '{count, plural, one {# file of this protocol could not be read.} other {# files of this protocol could not be read.}} You can download the copy without any files. It contains everything that was written in the protocol, but it cannot be imported as it is.',
    description:
      'Body of the dialog shown when a copy of a protocol is downloaded and some files of the protocol cannot be read. count is the number of files.',
  },
  withoutFiles: {
    id: 'fresco.useDownloadCopy.withoutFiles',
    defaultMessage: 'Download without files',
    description:
      'Button that downloads a copy of a protocol without its images, videos and other files.',
  },
  cancel: {
    id: 'fresco.useDownloadCopy.cancel',
    defaultMessage: 'Cancel',
    description:
      'Button that closes the dialog about files that cannot be read, without a download.',
  },
});

/**
 * Downloads a protocol from the browser. A copy that rescues somebody's work
 * may be unfinished, so nothing is refused here as it is on publishing.
 */
export function useDownloadCopy(): (
  document: Readonly<Record<string, unknown>>,
  manifest: CurrentProtocol['assetManifest'],
  name: string,
) => Promise<void> {
  const intl = useAppIntl();
  const { openDialog } = useDialog();
  const { resources } = useEditorHost();

  return useCallback(
    async (document, manifest, name) => {
      const save = async (files: CurrentProtocol['assetManifest']) =>
        saveBlob(
          await zipProtocol(document, files, (id) =>
            resources.readBlob(id).catch(() => null),
          ),
          `${name}.netcanvas`,
          {
            description: intl.formatMessage(messages.fileType),
            mimeType: 'application/zip',
            extension: '.netcanvas',
          },
        );
      try {
        await save(manifest);
      } catch (error) {
        if (!(error instanceof UnresolvedAssetsError)) throw error;
        const answer = await openDialog({
          type: 'choice',
          intent: 'warning',
          title: intl.formatMessage(messages.title),
          description: intl.formatMessage(messages.description, {
            count: error.assetNames.length,
          }),
          actions: {
            primary: {
              label: intl.formatMessage(messages.withoutFiles),
              value: true,
            },
            cancel: {
              label: intl.formatMessage(messages.cancel),
              value: false,
            },
          },
        });
        if (answer === true) await save(undefined);
      }
    },
    [intl, openDialog, resources],
  );
}
