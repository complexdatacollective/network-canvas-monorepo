import { Download, Ellipsis, Eye, Trash2, Upload } from 'lucide-react';
import { type SyntheticEvent, useEffect, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import type { ItemProps } from '@codaco/fresco-ui/collection/types';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';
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
      'Item in the menu of a resource card that opens a preview of the resource. Preview here is a verb.',
  },
  downloadResource: {
    id: 'architect.assetBrowser.assetCard.downloadResource',
    defaultMessage: 'Download resource',
    description:
      'Item in the menu of a resource card that downloads the resource file. Download here is a verb.',
  },
  deleteResource: {
    id: 'architect.assetBrowser.assetCard.deleteResource',
    defaultMessage: 'Delete resource',
    description:
      'Item in the menu of a resource card that deletes the resource. Delete here is a verb.',
  },
  unused: {
    id: 'architect.assetBrowser.assetCard.unused',
    defaultMessage: 'Unused',
    description:
      'Shown after the type of a resource on its card. It means that no stage in the protocol uses this resource.',
  },
  missing: {
    id: 'architect.assetBrowser.assetCard.missing',
    defaultMessage: 'File missing',
    description:
      'Shown after the type of a resource on its card. It means that the protocol lists this resource but its file is not stored, because the imported protocol file did not contain it.',
  },
  replaceResource: {
    id: 'architect.assetBrowser.assetCard.replaceResource',
    defaultMessage: 'Add the missing file',
    description:
      'Item in the menu of a resource card that opens a file picker so the researcher can supply the file missing for this resource.',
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

const stopCardSelection = (event: SyntheticEvent) => {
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
          className="absolute inset-0 size-full object-contain"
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
          className="absolute inset-0 size-full object-contain"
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
  const actions = [
    isUnresolved &&
      onReplace && {
        key: 'replace',
        label: messages.replaceResource,
        icon: <Upload />,
        onClick: () => onReplace(id),
        disabled: readOnly,
      },
    !isUnresolved &&
      onPreview && {
        key: 'preview',
        label: messages.previewResource,
        icon: <Eye />,
        onClick: () => onPreview(id),
      },
    !isUnresolved &&
      onDownload && {
        key: 'download',
        label: messages.downloadResource,
        icon: <Download />,
        onClick: () => onDownload(id),
      },
    // Offered for a resource in use too: the library then says why it cannot
    // be deleted.
    onDelete && {
      key: 'delete',
      label: messages.deleteResource,
      icon: <Trash2 />,
      onClick: () => onDelete(id, isUsed),
      disabled: readOnly,
    },
  ].filter((action) => action !== false && action !== null);

  return (
    <ResourceCard
      size="full"
      kind={type}
      name={name}
      picture={<AssetPreview id={id} name={name} source={source} type={type} />}
      {...(problem !== undefined && { status: intl.formatMessage(problem) })}
      statusIsProblem={isUnresolved}
      current={isCurrent}
      // The list keeps no selection of its own: a card is chosen through
      // `onSelect`, so the resource already chosen is the selected option.
      itemProps={{ ...itemProps, 'aria-selected': isCurrent }}
      actions={
        actions.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              // The card itself is chosen by a click or a key press, so the
              // button keeps its own from reaching it.
              onClick={stopCardSelection}
              onMouseDown={stopCardSelection}
              onKeyDown={stopCardSelection}
              render={
                <IconButton
                  icon={<Ellipsis />}
                  aria-label={`Actions for ${name}`}
                  variant="text"
                  size="sm"
                />
              }
            />
            <DropdownMenuContent align="end">
              {actions.map(({ key, label, icon, onClick, disabled }) => (
                <DropdownMenuItem
                  key={key}
                  icon={icon}
                  onClick={onClick}
                  disabled={disabled}
                >
                  {intl.formatMessage(label)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )
      }
    />
  );
};

export default AssetCard;
