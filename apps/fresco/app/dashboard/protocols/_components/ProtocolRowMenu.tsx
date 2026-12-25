'use client';

import {
  Copy,
  Download,
  Eye,
  FolderOpen,
  Link2,
  MoreHorizontal,
  PencilLine,
  Trash2,
} from 'lucide-react';
import { type ComponentProps, useId, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { IconButton } from '@codaco/fresco-ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@codaco/fresco-ui/DropdownMenu';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolHomePath } from '~/lib/protocol-editing/paths';
import type { ListedProtocol } from '~/queries/protocolSummary';

import type { useProtocolActions } from './useProtocolActions';

const messages = defineMessages({
  actions: {
    id: 'fresco.ProtocolRowMenu.actions',
    defaultMessage: 'Actions for {name}',
    description:
      'Accessible name of the button that opens the menu of a protocol in the list of protocols. name is the name of the protocol.',
  },
  open: {
    id: 'fresco.ProtocolRowMenu.open',
    defaultMessage: 'Open',
    description: 'Menu item that opens a protocol. A verb.',
  },
  edit: {
    id: 'fresco.ProtocolRowMenu.edit',
    defaultMessage: 'Edit',
    description:
      'Menu item that makes a draft of a published protocol and opens it for editing. A verb.',
  },
  editDraft: {
    id: 'fresco.ProtocolRowMenu.editDraft',
    defaultMessage: 'Edit draft',
    description: 'Menu item that opens the draft of a protocol for editing.',
  },
  viewDraft: {
    id: 'fresco.ProtocolRowMenu.viewDraft',
    defaultMessage: 'View draft',
    description:
      'Menu item that opens the draft of a protocol while another person is editing it.',
  },
  copyLink: {
    id: 'fresco.ProtocolRowMenu.copyLink',
    defaultMessage: 'Copy participant link',
    description:
      'Menu item that copies the link with which participants start an interview of a protocol.',
  },
  notPublished: {
    id: 'fresco.ProtocolRowMenu.notPublished',
    defaultMessage: 'Publish the protocol first',
    description:
      'Reason, shown below a menu item, why the item is unavailable for a protocol that was never published.',
  },
  download: {
    id: 'fresco.ProtocolRowMenu.download',
    defaultMessage: 'Download version {version, number}',
    description:
      'Menu item that downloads the file of the live version of a protocol. version is the number of the version.',
  },
  downloadLive: {
    id: 'fresco.ProtocolRowMenu.downloadLive',
    defaultMessage: 'Download',
    description:
      'Menu item that would download the file of the live version of a protocol, which does not exist yet. A verb.',
  },
  duplicate: {
    id: 'fresco.ProtocolRowMenu.duplicate',
    defaultMessage: 'Duplicate as a new protocol',
    description: 'Menu item that makes a copy of a protocol.',
  },
  upgradeFirst: {
    id: 'fresco.ProtocolRowMenu.upgradeFirst',
    defaultMessage: 'Upgrade the protocol first',
    description:
      'Reason, shown below a menu item, why a protocol in an older format cannot be duplicated.',
  },
  delete: {
    id: 'fresco.ProtocolRowMenu.delete',
    defaultMessage: 'Delete protocol',
    description:
      'Menu item that asks for confirmation and then deletes a protocol with all its versions.',
  },
});

/** An item that says below its label why it is unavailable. */
function ReasonItem({
  unavailable,
  children,
  ...props
}: ComponentProps<typeof DropdownMenuItem> & { unavailable: string | null }) {
  const reasonId = useId();
  return (
    <DropdownMenuItem
      {...props}
      disabled={unavailable !== null}
      aria-describedby={unavailable === null ? undefined : reasonId}
    >
      {unavailable === null ? (
        children
      ) : (
        <span>
          {children}
          <span id={reasonId} className="block text-sm">
            {unavailable}
          </span>
        </span>
      )}
    </DropdownMenuItem>
  );
}

type ProtocolRowMenuProps = Readonly<{
  protocol: ListedProtocol;
  actions: ReturnType<typeof useProtocolActions>;
  hasParticipantLink: boolean;
  onDelete: (opener: HTMLElement | null) => void;
}>;

export default function ProtocolRowMenu({
  protocol: { lineageId, name, live, draft },
  actions: { isOlderSchema, edit, copyLink, downloadVersion, duplicate },
  hasParticipantLink,
  onDelete,
}: ProtocolRowMenuProps) {
  const intl = useAppIntl();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const notPublished =
    live === null ? intl.formatMessage(messages.notPublished) : null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={triggerRef}
        render={
          <IconButton
            variant="text"
            size="sm"
            aria-label={intl.formatMessage(messages.actions, { name })}
            icon={<MoreHorizontal />}
          />
        }
        nativeButton
      />
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          icon={<FolderOpen />}
          render={<GuardedLink href={protocolHomePath(lineageId)} />}
        >
          {intl.formatMessage(messages.open)}
        </DropdownMenuItem>
        <DropdownMenuItem
          icon={edit.kind === 'viewDraft' ? <Eye /> : <PencilLine />}
          {...(edit.href
            ? { render: <GuardedLink href={edit.href} /> }
            : { onClick: edit.start, disabled: edit.isStarting })}
        >
          {intl.formatMessage(messages[edit.kind])}
        </DropdownMenuItem>
        {hasParticipantLink && (
          <ReasonItem
            icon={<Link2 />}
            unavailable={notPublished}
            onClick={copyLink}
          >
            {intl.formatMessage(messages.copyLink)}
          </ReasonItem>
        )}
        <ReasonItem
          icon={<Download />}
          unavailable={notPublished}
          onClick={() => live && downloadVersion(live.rowId)}
        >
          {live
            ? intl.formatMessage(messages.download, {
                version: live.versionNumber,
              })
            : intl.formatMessage(messages.downloadLive)}
        </ReasonItem>
        <ReasonItem
          icon={<Copy />}
          unavailable={
            isOlderSchema && draft === null
              ? intl.formatMessage(messages.upgradeFirst)
              : null
          }
          onClick={duplicate}
        >
          {intl.formatMessage(messages.duplicate)}
        </ReasonItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          icon={<Trash2 />}
          className="text-destructive"
          onClick={() => onDelete(triggerRef.current)}
        >
          {intl.formatMessage(messages.delete)}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
