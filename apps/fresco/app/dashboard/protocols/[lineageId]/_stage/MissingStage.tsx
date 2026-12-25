'use client';

import { type ReactNode, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import Heading from '@codaco/fresco-ui/typography/Heading';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { useLeaveCheck } from '~/components/navigation/LeaveGuard';
import { useDiscardStageDialog } from '~/components/navigation/useDiscardStageDialog';

import { useStageWorkSlot } from '../_shell/PageSlots';
import { useProtocol } from '../_shell/ProtocolContext';
import TakenOverPage from '../_together/TakenOverPage';
import { useDownloadCopy } from '../_together/useDownloadCopy';

const messages = defineMessages({
  title: {
    id: 'fresco.MissingStage.title',
    defaultMessage: 'Stage removed',
    description:
      'Title of the page shown in place of an open stage with unsaved changes when another person has removed the stage from the protocol.',
  },
});

/**
 * For a stage that is not in the protocol. If it was open with changes and
 * another person removed it, the changes can still be downloaded.
 */
export default function MissingStage({
  stageId,
  protocol,
  children,
}: Readonly<{
  stageId: string;
  protocol: CurrentProtocol;
  /** Shown when there is nothing to rescue. */
  children: ReactNode;
}>) {
  const intl = useAppIntl();
  const { summary } = useProtocol();
  const download = useDownloadCopy();
  const slot = useStageWorkSlot();
  // Read at once, because the open stage leaves the page with this render.
  const [work, setWork] = useState(() =>
    slot?.stageId === stageId ? slot.read(protocol) : null,
  );
  const hasChanges = work?.hasChanges === true;
  useLeaveCheck({ hasUnsaved: () => hasChanges, ask: useDiscardStageDialog() });

  if (work === null || !hasChanges) {
    return children;
  }
  return (
    <div className="max-w-5xl">
      <Heading level="h1" className="sr-only" {...routeFocusTargetProps}>
        {intl.formatMessage(messages.title)}
      </Heading>
      <TakenOverPage
        changes={work.changes.map((change) => ({
          ...change,
          inDraft: change.saved,
          isChangedTwice: false,
        }))}
        localization={protocol.localization}
        isStageChanged={false}
        isRemoved
        onDownload={() =>
          void download(work.protocol, protocol.assetManifest, summary.name)
        }
        onDiscard={() => setWork(null)}
      />
    </div>
  );
}
