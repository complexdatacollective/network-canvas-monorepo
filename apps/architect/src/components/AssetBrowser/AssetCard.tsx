import { Download, Eye, Trash2, Upload } from 'lucide-react';
import {
  type MouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import ResourceCard, {
  type ResourceCardProps,
} from '@codaco/protocol-builder/resources/components/ResourceCard';
import ResourcePictureFrame from '@codaco/protocol-builder/resources/components/ResourcePictureFrame';
import { useProtocolReadOnly } from '~/hooks/useProtocolReadOnly';
import { getBundledAssetUrl } from '~/templates/bundled-asset-url';
import { getAssetBlobUrl, revokeBlobUrl } from '~/utils/assetUtils';
import { reportError } from '~/utils/reportError';
const messages = defineMessages({
  previewResource: {
    id: 'architect.assetBrowser.assetCard.previewResource',
    defaultMessage: 'Preview resource',
    description:
      'Tooltip of the icon button on a resource card that opens a preview of the resource. Preview here is a verb.',
  },
  downloadResource: {
    id: 'architect.assetBrowser.assetCard.downloadResource',
    defaultMessage: 'Download resource',
    description:
      'Tooltip of the icon button on a resource card that downloads the resource file. Download here is a verb.',
  },
  thisResourceIsInUseBy: {
    id: 'architect.assetBrowser.assetCard.thisResourceIsInUseBy',
    defaultMessage:
      'This resource is in use by the protocol and cannot be deleted',
    description:
      'Tooltip of the delete button on a resource card when the resource is used by a stage in the protocol and therefore cannot be deleted.',
  },
  deleteResource: {
    id: 'architect.assetBrowser.assetCard.deleteResource',
    defaultMessage: 'Delete resource',
    description:
      'Tooltip of the icon button on a resource card that deletes the resource. Delete here is a verb.',
  },
  unused: {
    id: 'architect.assetBrowser.assetCard.unused',
    defaultMessage: 'Unused',
    description:
      'Badge on a resource card showing that no stage in the protocol uses this resource.',
  },
  missing: {
    id: 'architect.assetBrowser.assetCard.missing',
    defaultMessage: 'File missing',
    description:
      'Badge on a resource card showing that the protocol lists this resource but its file is not stored, because the imported protocol file did not contain it.',
  },
  replaceResource: {
    id: 'architect.assetBrowser.assetCard.replaceResource',
    defaultMessage: 'Add the missing file',
    description:
      'Tooltip of the icon button on a resource card that opens a file picker so the researcher can supply the file missing for this resource.',
  },
});

type AssetType = ResourceCardProps['kind'];

type AssetCardProps = {
  id: string;
  /** The resource already chosen, when the library is used to choose one. */
  isCurrent?: boolean;
  isUsed?: boolean;
  /**
   * The protocol declares this resource but no file is stored for it — it came
   * from an archive that did not contain one. Everything else about the
   * resource is intact, so the card shows it and offers the one action that
   * resolves it.
   */
  isUnresolved?: boolean;
  name: string;
  source?: string;
  type: AssetType;
  itemProps: ItemProps;
  onDelete?: ((id: string, isUsed: boolean) => void) | null;
  onDownload?: ((id: string) => void) | null;
  onPreview?: ((id: string) => void) | null;
  onReplace?: ((id: string) => void) | null;
};

const PREVIEW_URL_TYPES = new Set<AssetType>(['image', 'video']);

type AssetPreviewUrl = {
  url: string;
  revoke: boolean;
};

const loadAssetPreviewUrl = async (
  id: string,
  source: string | undefined,
): Promise<AssetPreviewUrl | null> => {
  try {
    const blobUrl = await getAssetBlobUrl(id);
    if (blobUrl) {
      return { url: blobUrl, revoke: true };
    }
  } catch (error) {
    reportError(error);
  }

  const bundledUrl = await getBundledAssetUrl(source);
  return bundledUrl ? { url: bundledUrl, revoke: false } : null;
};

const useAssetPreviewUrl = (
  id: string,
  source: string | undefined,
  type: AssetType,
) => {
  // The URL is stored against the asset it was read for, so the card that is
  // rendering now can never show the previous asset's preview: a URL that does
  // not belong to this asset is simply not used, and there is no clearing
  // setState racing the read that replaces it.
  const [loaded, setLoaded] = useState<{
    id: string;
    source: string | undefined;
    type: AssetType;
    url: string;
  } | null>(null);

  useEffect(() => {
    let isMounted = true;
    let currentUrl: AssetPreviewUrl | null = null;

    if (!PREVIEW_URL_TYPES.has(type)) {
      return undefined;
    }

    const loadPreviewUrl = async () => {
      const nextUrl = await loadAssetPreviewUrl(id, source);
      if (!nextUrl) return;

      if (!isMounted) {
        if (nextUrl.revoke) {
          revokeBlobUrl(nextUrl.url);
        }
        return;
      }

      currentUrl = nextUrl;
      setLoaded({ id, source, type, url: nextUrl.url });
    };

    void loadPreviewUrl();

    return () => {
      isMounted = false;
      if (currentUrl?.revoke) {
        revokeBlobUrl(currentUrl.url);
      }
    };
  }, [id, source, type]);

  if (
    !loaded ||
    loaded.id !== id ||
    loaded.source !== source ||
    loaded.type !== type
  ) {
    return null;
  }

  return loaded.url;
};

const stopCardSelection = (event: MouseEvent) => {
  event.stopPropagation();
};

const AssetPreview = ({
  id,
  name,
  source,
  type,
}: {
  id: string;
  name: string;
  source?: string;
  type: AssetType;
}) => {
  const previewUrl = useAssetPreviewUrl(id, source, type);

  if (type === 'image' && previewUrl) {
    return (
      <ResourcePictureFrame kind={type}>
        <img
          src={previewUrl}
          alt={name}
          className="col-start-1 row-start-1 max-h-40 w-full object-contain object-center"
          draggable={false}
        />
      </ResourcePictureFrame>
    );
  }

  if (type === 'video' && previewUrl) {
    return (
      <ResourcePictureFrame kind={type}>
        <video
          src={previewUrl}
          aria-label={`${name} video preview`}
          lang="en"
          className="col-start-1 row-start-1 max-h-40 w-full object-contain object-center"
          muted
          playsInline
          disablePictureInPicture
          preload="auto"
        />
      </ResourcePictureFrame>
    );
  }

  return <ResourcePictureFrame kind={type} />;
};

const AssetCard = ({
  id,
  isCurrent = false,
  isUsed = false,
  isUnresolved = false,
  name,
  source,
  type,
  itemProps,
  onDelete = null,
  onDownload = null,
  onPreview = null,
  onReplace = null,
}: AssetCardProps) => {
  const intl = useAppIntl();
  const readOnly = useProtocolReadOnly();
  const problem = isUnresolved
    ? messages.missing
    : isUsed
      ? undefined
      : messages.unused;
  const handleDelete = useCallback(
    (event: MouseEvent) => {
      event.stopPropagation();
      onDelete?.(id, isUsed);
    },
    [id, isUsed, onDelete],
  );

  const handlePreview = useCallback(
    (event: MouseEvent) => {
      event.stopPropagation();
      onPreview?.(id);
    },
    [id, onPreview],
  );

  const handleDownload = useCallback(
    (event: MouseEvent) => {
      event.stopPropagation();
      onDownload?.(id);
    },
    [id, onDownload],
  );

  const handleReplace = useCallback(
    (event: MouseEvent) => {
      event.stopPropagation();
      onReplace?.(id);
    },
    [id, onReplace],
  );

  const actions = useMemo(
    () => [
      isUnresolved && onReplace && (
        <IconButton
          key="replace"
          icon={<Upload />}
          aria-label={`Add the file for ${name}`}
          title={intl.formatMessage(messages.replaceResource)}
          color="primary"
          variant="text"
          size="sm"
          onClick={handleReplace}
          onMouseDown={stopCardSelection}
          disabled={readOnly}
        />
      ),
      !isUnresolved && onPreview && (
        <IconButton
          key="preview"
          icon={<Eye />}
          aria-label={`Preview ${name}`}
          title={intl.formatMessage(messages.previewResource)}
          color="info"
          variant="text"
          size="sm"
          onClick={handlePreview}
          onMouseDown={stopCardSelection}
        />
      ),
      !isUnresolved && onDownload && (
        <IconButton
          key="download"
          icon={<Download />}
          aria-label={`Download ${name}`}
          title={intl.formatMessage(messages.downloadResource)}
          color="success"
          variant="text"
          size="sm"
          onClick={handleDownload}
          onMouseDown={stopCardSelection}
        />
      ),
      onDelete && (
        <IconButton
          key="delete"
          icon={<Trash2 />}
          aria-label={
            isUsed
              ? `${name} is in use and cannot be deleted`
              : `Delete ${name}`
          }
          title={
            isUsed
              ? intl.formatMessage(messages.thisResourceIsInUseBy)
              : intl.formatMessage(messages.deleteResource)
          }
          color="destructive"
          variant="text"
          size="sm"
          onClick={handleDelete}
          onMouseDown={stopCardSelection}
          disabled={readOnly}
        />
      ),
    ],
    [
      handleDelete,
      handleDownload,
      handlePreview,
      handleReplace,
      isUnresolved,
      isUsed,
      name,
      onDelete,
      onDownload,
      onPreview,
      onReplace,
      intl,
      readOnly,
    ],
  );

  return (
    <ResourceCard
      kind={type}
      name={name}
      picture={<AssetPreview id={id} name={name} source={source} type={type} />}
      {...(problem !== undefined && {
        status: { label: intl.formatMessage(problem), tone: 'destructive' },
      })}
      current={isCurrent}
      // The list keeps no selection of its own: a card is chosen through
      // `onSelect`, so the resource already chosen is the selected option.
      itemProps={{ ...itemProps, 'aria-selected': isCurrent }}
      className="h-80"
      actions={
        actions.some(Boolean) && (
          <div className="flex justify-end gap-1 opacity-70 transition-opacity group-focus-within/resource:opacity-100 group-hover/resource:opacity-100">
            {actions}
          </div>
        )
      }
    />
  );
};

export default AssetCard;
