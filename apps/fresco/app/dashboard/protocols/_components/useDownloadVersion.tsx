'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import { useToast } from '@codaco/fresco-ui/Toast';
import { useDownload } from '~/hooks/useDownload';

const messages = defineMessages({
  downloading: {
    id: 'fresco.useDownloadVersion.downloading',
    defaultMessage: 'Downloading protocol...',
    description:
      'Toast shown while the file of a protocol is being downloaded.',
  },
  downloaded: {
    id: 'fresco.useDownloadVersion.downloaded',
    defaultMessage: 'Protocol downloaded!',
    description:
      'Toast shown after the file of a protocol has been downloaded.',
  },
  notDownloaded: {
    id: 'fresco.useDownloadVersion.notDownloaded',
    defaultMessage: 'Failed to download protocol.',
    description:
      'Error toast shown when downloading the file of a protocol failed.',
  },
});

const fileNameOf = (name: string) =>
  name.endsWith('.netcanvas') ? name : `${name}.netcanvas`;

/** Downloads the file of a published version of the protocol with this name. */
export function useDownloadVersion(name: string) {
  const { promise } = useToast();
  const download = useDownload();

  const readFile = async (versionId: string) => {
    const response = await fetch(`/api/protocol-versions/${versionId}/file`);
    if (!response.ok) throw new Error('The file could not be read');
    const url = URL.createObjectURL(await response.blob());
    download(url, fileNameOf(name));
    URL.revokeObjectURL(url);
  };

  return (versionId: string) => {
    void promise(readFile(versionId), {
      loading: { description: <AppMessage message={messages.downloading} /> },
      success: { description: <AppMessage message={messages.downloaded} /> },
      error: { description: <AppMessage message={messages.notDownloaded} /> },
    });
  };
}
