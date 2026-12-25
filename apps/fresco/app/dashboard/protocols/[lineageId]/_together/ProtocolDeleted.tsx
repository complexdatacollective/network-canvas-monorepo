'use client';

import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { useEditorHost } from '@codaco/protocol-builder/host/EditorHostProvider';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolHomePath } from '~/lib/protocol-editing/paths';

import { useStageWorkSlot } from '../_shell/PageSlots';
import { useProtocol } from '../_shell/ProtocolContext';
import { useDownloadCopy } from './useDownloadCopy';

const messages = defineMessages({
  title: {
    id: 'fresco.ProtocolDeleted.title',
    defaultMessage: 'This protocol was deleted',
    description:
      'Title of the page shown when a person has deleted a protocol while it was open here.',
  },
  description: {
    id: 'fresco.ProtocolDeleted.description',
    defaultMessage:
      '“{name}” was deleted while you had it open. This page still has the draft as you last saw it, and you can download a copy. When you leave this page, the draft is gone.',
    description:
      'Body of the page shown when a person has deleted a protocol while it was open here. name is the name of the protocol. A button that downloads a copy is below it.',
  },
  discardedTitle: {
    id: 'fresco.ProtocolDeleted.discardedTitle',
    defaultMessage: 'The draft was discarded',
    description:
      'Title of the page shown when a person has discarded the draft of a protocol while it was open here. The published versions of the protocol still exist.',
  },
  discardedDescription: {
    id: 'fresco.ProtocolDeleted.discardedDescription',
    defaultMessage:
      'The draft of “{name}” was discarded while you had it open. The published versions of the protocol stay as they are. This page still has the draft as you last saw it, and you can download a copy. When you leave this page, the draft is gone.',
    description:
      'Body of the page shown when a person has discarded the draft of a protocol while it was open here. name is the name of the protocol. A button that downloads a copy is below it.',
  },
  unsaved: {
    id: 'fresco.ProtocolDeleted.unsaved',
    defaultMessage:
      'The copy includes the changes to the open stage that you had not saved. What you entered in an open dialog, and files that you added and did not save, are not included.',
    description:
      'Shown on the page about a deleted protocol or a discarded draft when a stage with unsaved changes was open.',
  },
  download: {
    id: 'fresco.ProtocolDeleted.download',
    defaultMessage: 'Download a copy',
    description:
      'Button that downloads a draft that was deleted or discarded. The browser still has it.',
  },
  back: {
    id: 'fresco.ProtocolDeleted.back',
    defaultMessage: 'Show all protocols',
    description:
      'Link on the page about a deleted protocol. It leads to the list of all protocols.',
  },
  open: {
    id: 'fresco.ProtocolDeleted.open',
    defaultMessage: 'Open the protocol',
    description:
      'Link on the page about a discarded draft. It leads to the protocol, which still has its published versions.',
  },
});

const linkClass =
  'focusable text-link rounded-xs font-bold underline underline-offset-2';

/** In place of the whole editor, after somebody has deleted or discarded it. */
export default function ProtocolDeleted() {
  const intl = useAppIntl();
  const { summary, lease } = useProtocol();
  const isDiscarded = lease.status === 'discarded';
  const { protocol } = useEditorHost().protocol.getSnapshot();
  const work = useStageWorkSlot();
  const download = useDownloadCopy();
  // Read at once, because the open stage leaves the page with this render.
  const [copy] = useState(() => {
    const read = work?.read(protocol);
    return read?.hasChanges
      ? { document: read.protocol, hasUnsaved: true }
      : { document: protocol, hasUnsaved: false };
  });

  return (
    <main className="phone-landscape:px-6 mx-auto w-full max-w-2xl px-4 py-10">
      <Heading level="h1" {...routeFocusTargetProps}>
        {intl.formatMessage(
          isDiscarded ? messages.discardedTitle : messages.title,
        )}
      </Heading>
      <div role="alert">
        <Paragraph dir="auto" className="text-match-parent wrap-anywhere">
          {intl.formatMessage(
            isDiscarded ? messages.discardedDescription : messages.description,
            { name: summary.name },
          )}
        </Paragraph>
        {copy.hasUnsaved && (
          <Paragraph>{intl.formatMessage(messages.unsaved)}</Paragraph>
        )}
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Button
          color="primary"
          onClick={() =>
            void download(copy.document, protocol.assetManifest, summary.name)
          }
        >
          {intl.formatMessage(messages.download)}
        </Button>
        {isDiscarded ? (
          // The browser loads the page. The router can keep this page when the
          // protocol has a new draft, which has the same address.
          <a href={protocolHomePath(summary.lineageId)} className={linkClass}>
            {intl.formatMessage(messages.open)}
          </a>
        ) : (
          <GuardedLink href="/dashboard/protocols" className={linkClass}>
            {intl.formatMessage(messages.back)}
          </GuardedLink>
        )}
      </div>
    </main>
  );
}
