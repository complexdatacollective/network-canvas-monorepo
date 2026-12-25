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
  unsaved: {
    id: 'fresco.ProtocolDeleted.unsaved',
    defaultMessage:
      'The copy includes the changes to the open stage that you had not saved.',
    description:
      'Shown on the page about a deleted protocol when a stage with unsaved changes was open.',
  },
  download: {
    id: 'fresco.ProtocolDeleted.download',
    defaultMessage: 'Download a copy',
    description:
      'Button that downloads the draft of a deleted protocol from the browser.',
  },
  back: {
    id: 'fresco.ProtocolDeleted.back',
    defaultMessage: 'Show all protocols',
    description:
      'Link on the page about a deleted protocol. It leads to the list of all protocols.',
  },
});

/** In place of the whole editor, after somebody has deleted the protocol. */
export default function ProtocolDeleted() {
  const intl = useAppIntl();
  const { summary } = useProtocol();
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
        {intl.formatMessage(messages.title)}
      </Heading>
      <div role="alert">
        <Paragraph dir="auto" className="text-match-parent wrap-anywhere">
          {intl.formatMessage(messages.description, { name: summary.name })}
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
        <GuardedLink
          href="/dashboard/protocols"
          className="focusable text-link rounded-xs font-bold underline underline-offset-2"
        >
          {intl.formatMessage(messages.back)}
        </GuardedLink>
      </div>
    </main>
  );
}
