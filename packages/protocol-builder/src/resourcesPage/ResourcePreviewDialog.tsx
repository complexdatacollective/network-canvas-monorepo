import { CopyIcon as ContentCopyIcon, DownloadIcon } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage, useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { ASSET_KEY_PLACEHOLDER } from '@codaco/protocol-builder-core/sections/protocol-document';

import { useEditorHost } from '../host/EditorHostProvider.tsx';
import GeoJsonTable from './GeoJsonTable.tsx';
import NetworkTable from './NetworkTable.tsx';
import { useResourceMeta } from './useResourceMeta.ts';
import { useResourceUrl } from './useResourceUrl.ts';

const messages = defineMessages({
  closePreview: {
    id: 'protocolBuilder.assetBrowser.preview.closePreview',
    defaultMessage: 'Close preview',
    description:
      'Button in the footer of the resource preview dialog that closes the dialog.',
  },
  downloadAsset: {
    id: 'protocolBuilder.assetBrowser.preview.downloadAsset',
    defaultMessage: 'Download asset',
    description:
      'Button in the footer of the resource preview dialog that downloads the previewed resource file (image, video, audio, network data or GeoJSON). Download is a verb; asset means resource.',
  },
  copyAPIKey: {
    id: 'protocolBuilder.assetBrowser.preview.copyAPIKey',
    defaultMessage: 'Copy API Key',
    description:
      'Button in the footer of the preview dialog for an API key resource that copies the key to the clipboard. Replaces the download button for API keys.',
  },
});

const extraMessages = defineMessages({
  unavailable: {
    id: 'protocolBuilder.assetBrowser.preview.unavailable',
    defaultMessage: 'No preview available.',
    description:
      'Message shown in the resource preview dialog when the resource has a kind that cannot be previewed.',
  },
  keyWithheld: {
    id: 'protocolBuilder.assetBrowser.preview.keyWithheld',
    defaultMessage: 'The value of this API key is not shown.',
    description:
      'Message shown in the preview dialog of an API key resource in place of the key, when the application keeps the value of the key secret from the browser.',
  },
});

type MediaKind = 'image' | 'audio' | 'video';

const Media = ({ id, kind }: Readonly<{ id: string; kind: MediaKind }>) => {
  const url = useResourceUrl(id);
  if (kind === 'audio') {
    // oxlint-disable-next-line jsx-a11y/media-has-caption -- protocol media carries no caption file and the asset schema has no field for one
    return <audio src={url} controls />;
  }
  if (kind === 'video') {
    return (
      // oxlint-disable-next-line jsx-a11y/media-has-caption -- protocol media carries no caption file and the asset schema has no field for one
      <video
        src={url}
        className="max-h-full max-w-full object-contain"
        controls
        playsInline
      />
    );
  }
  return url === undefined ? null : (
    <div className="flex items-center justify-center">
      <img src={url} alt="" className="max-h-full max-w-full object-contain" />
    </div>
  );
};

const Content = ({
  id,
  type,
  apiKey,
}: Readonly<{ id: string; type?: string; apiKey?: string }>) => {
  switch (type) {
    case 'image':
    case 'audio':
    case 'video':
      return <Media id={id} kind={type} />;
    case 'network':
      return <NetworkTable id={id} />;
    case 'geojson':
      return <GeoJsonTable id={id} />;
    case 'apikey':
      return apiKey === undefined ? (
        <Paragraph>
          <AppMessage message={extraMessages.keyWithheld} />
        </Paragraph>
      ) : (
        <Heading level="h1" className="wrap-break-word">
          {apiKey}
        </Heading>
      );
    case undefined:
    default:
      return (
        <Paragraph>
          <AppMessage message={extraMessages.unavailable} />
        </Paragraph>
      );
  }
};

type ResourcePreviewDialogProps = Readonly<{
  open: boolean;
  /** Told that the dialog has finished closing. */
  onExitComplete: () => void;
  id: string;
  onDownload: (id: string) => void;
  onClose: () => void;
}>;

/** Shows the content of a resource, which can be downloaded or copied. */
export default function ResourcePreviewDialog({
  open,
  onExitComplete,
  id,
  onDownload,
  onClose,
}: ResourcePreviewDialogProps) {
  const intl = useAppIntl();
  const { reportError } = useEditorHost();
  const { name, type, value } = useResourceMeta(id);
  // A host that keeps keys on its server sends nothing, or a placeholder.
  const apiKey =
    value === undefined || value === '' || value === ASSET_KEY_PLACEHOLDER
      ? undefined
      : value;

  return (
    <Dialog
      open={open}
      onExitComplete={onExitComplete}
      closeDialog={onClose}
      title={name}
      size="workspace"
      footer={
        <>
          <Button color="default" onClick={onClose}>
            {intl.formatMessage(messages.closePreview)}
          </Button>
          {type !== 'apikey' && (
            <Button
              onClick={() => onDownload(id)}
              icon={<DownloadIcon />}
              color="primary"
            >
              {intl.formatMessage(messages.downloadAsset)}
            </Button>
          )}
          {apiKey !== undefined && (
            <Button
              onClick={() => {
                navigator.clipboard
                  .writeText(apiKey)
                  .catch((error: unknown) => {
                    reportError(error, 'copyApiKey');
                  });
              }}
              icon={<ContentCopyIcon />}
            >
              {intl.formatMessage(messages.copyAPIKey)}
            </Button>
          )}
        </>
      }
    >
      <Content id={id} {...(type && { type })} {...(apiKey && { apiKey })} />
    </Dialog>
  );
}
