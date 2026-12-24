import { Download, Ellipsis, Eye, Trash2, Upload } from 'lucide-react';
import type { SyntheticEvent } from 'react';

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

import { useEditorReadOnly } from '../host/EditorHostProvider.tsx';
import { useReadOnlyReasonId } from '../host/ReadOnlyReason.tsx';
import ResourceCard from '../resources/components/ResourceCard.tsx';
import ResourcePictureFrame from '../resources/components/ResourcePictureFrame.tsx';
import type { ResourceKind } from '../resources/types.ts';
import { useResourceUrl } from './useResourceUrl.ts';

const messages = defineMessages({
  previewResource: {
    id: 'protocolBuilder.assetBrowser.assetCard.previewResource',
    defaultMessage: 'Preview resource',
    description:
      'Item in the menu of a resource card that opens a preview of the resource. Preview here is a verb.',
  },
  downloadResource: {
    id: 'protocolBuilder.assetBrowser.assetCard.downloadResource',
    defaultMessage: 'Download resource',
    description:
      'Item in the menu of a resource card that downloads the resource file. Download here is a verb.',
  },
  deleteResource: {
    id: 'protocolBuilder.assetBrowser.assetCard.deleteResource',
    defaultMessage: 'Delete resource',
    description:
      'Item in the menu of a resource card that deletes the resource. Delete here is a verb.',
  },
  unused: {
    id: 'protocolBuilder.assetBrowser.assetCard.unused',
    defaultMessage: 'Unused',
    description:
      'Shown after the type of a resource on its card. It means that no stage in the protocol uses this resource.',
  },
  missing: {
    id: 'protocolBuilder.assetBrowser.assetCard.missing',
    defaultMessage: 'File missing',
    description:
      'Shown after the type of a resource on its card. It means that the protocol lists this resource but its file is not stored, because the imported protocol file did not contain it.',
  },
  replaceResource: {
    id: 'protocolBuilder.assetBrowser.assetCard.replaceResource',
    defaultMessage: 'Add the missing file',
    description:
      'Item in the menu of a resource card that opens a file picker so the researcher can supply the file missing for this resource.',
  },
});

type LibraryPictureProps = Readonly<{
  id: string;
  name: string;
  kind: ResourceKind;
}>;

const Picture = ({
  id,
  name,
  kind,
}: LibraryPictureProps & Readonly<{ kind: 'image' | 'video' }>) => {
  const url = useResourceUrl(id);
  if (url === undefined) return <ResourcePictureFrame kind={kind} />;
  return (
    <ResourcePictureFrame kind={kind}>
      {kind === 'image' ? (
        <img
          src={url}
          alt={name}
          className="absolute inset-0 size-full object-contain"
          draggable={false}
        />
      ) : (
        <video
          src={url}
          aria-label={`${name} video preview`}
          lang="en"
          className="absolute inset-0 size-full object-contain"
          muted
          playsInline
          disablePictureInPicture
          preload="auto"
        />
      )}
    </ResourcePictureFrame>
  );
};

// Only the file of an image or a video is read, because only those are shown.
const LibraryPicture = ({ kind, ...props }: LibraryPictureProps) =>
  kind === 'image' || kind === 'video' ? (
    <Picture kind={kind} {...props} />
  ) : (
    <ResourcePictureFrame kind={kind} />
  );

const stopCardActivation = (event: SyntheticEvent) => {
  event.stopPropagation();
};

export type LibraryCardProps = Readonly<{
  id: string;
  name: string;
  kind: ResourceKind;
  used: boolean;
  /**
   * The protocol lists the resource but its file is not stored, because the
   * imported protocol file did not contain it.
   */
  missing: boolean;
  itemProps: ItemProps;
  onPreview: (id: string) => void;
  onDownload: (id: string) => void;
  onDelete: (id: string) => void;
  /** Asks for the file that is missing. */
  onReplace: (id: string) => void;
  /** The id of the element that says why no file can be supplied for now. */
  replaceUnavailableId?: string | undefined;
}>;

/** A resource as the Resources page draws it, with the menu of its actions. */
export default function LibraryCard({
  id,
  name,
  kind,
  used,
  missing,
  itemProps,
  onPreview,
  onDownload,
  onDelete,
  onReplace,
  replaceUnavailableId,
}: LibraryCardProps) {
  const intl = useAppIntl();
  const readOnly = useEditorReadOnly();
  const readOnlyReasonId = useReadOnlyReasonId();
  const problem = missing
    ? messages.missing
    : used
      ? undefined
      : messages.unused;
  const actions = [
    missing && {
      key: 'replace',
      label: messages.replaceResource,
      icon: <Upload />,
      onClick: () => onReplace(id),
      disabled: readOnly || replaceUnavailableId !== undefined,
      reasonId: readOnlyReasonId ?? replaceUnavailableId,
    },
    !missing && {
      key: 'preview',
      label: messages.previewResource,
      icon: <Eye />,
      onClick: () => onPreview(id),
    },
    !missing &&
      kind !== 'apikey' && {
        key: 'download',
        label: messages.downloadResource,
        icon: <Download />,
        onClick: () => onDownload(id),
      },
    // Offered for a resource in use too: the library then says why it cannot
    // be deleted.
    {
      key: 'delete',
      label: messages.deleteResource,
      icon: <Trash2 />,
      onClick: () => onDelete(id),
      disabled: readOnly,
      reasonId: readOnlyReasonId,
    },
  ].filter((action) => action !== false);

  return (
    <ResourceCard
      size="full"
      kind={kind}
      name={name}
      picture={<LibraryPicture id={id} name={name} kind={kind} />}
      {...(problem !== undefined && { status: intl.formatMessage(problem) })}
      statusIsProblem={missing}
      itemProps={itemProps}
      actions={
        <DropdownMenu>
          <DropdownMenuTrigger
            // The card itself opens on a click or a key press, so the
            // button keeps its own from reaching it.
            onClick={stopCardActivation}
            onMouseDown={stopCardActivation}
            onKeyDown={stopCardActivation}
            render={
              <IconButton
                icon={<Ellipsis />}
                aria-label={`Actions for ${name}`}
                variant="text"
              />
            }
          />
          <DropdownMenuContent align="end">
            {actions.map(
              ({ key, label, icon, onClick, disabled, reasonId }) => (
                <DropdownMenuItem
                  key={key}
                  icon={icon}
                  onClick={onClick}
                  disabled={disabled}
                  aria-describedby={disabled ? reasonId : undefined}
                >
                  {intl.formatMessage(label)}
                </DropdownMenuItem>
              ),
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      }
    />
  );
}
