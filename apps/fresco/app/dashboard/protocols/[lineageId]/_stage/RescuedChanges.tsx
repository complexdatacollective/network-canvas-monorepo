'use client';

import { useMemo } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import Heading from '@codaco/fresco-ui/typography/Heading';
import type { CurrentProtocol } from '@codaco/protocol-validation';
import { useLeaveCheck } from '~/components/navigation/LeaveGuard';
import { useDiscardStageDialog } from '~/components/navigation/useDiscardStageDialog';

import { type StageWork, usePublishedStageWork } from '../_shell/PageSlots';
import { useProtocol } from '../_shell/ProtocolContext';
import TakenOverPage from '../_together/TakenOverPage';
import { useDownloadCopy } from '../_together/useDownloadCopy';
import { besideDraft } from './changedSettings';
import { storedStageFields } from './useStageWork';

const messages = defineMessages({
  title: {
    id: 'fresco.RescuedChanges.title',
    defaultMessage: 'Unsaved changes to a removed stage',
    description:
      'Title of the page shown in place of an open stage with unsaved changes when another person has removed the stage from the protocol.',
  },
});

/** The unsaved changes to a stage that another person removed while it was open. */
export default function RescuedChanges({
  work,
  stageId,
  protocol,
  onDiscard,
}: Readonly<{
  work: StageWork;
  stageId: string;
  protocol: CurrentProtocol;
  onDiscard: () => void;
}>) {
  const intl = useAppIntl();
  const { summary } = useProtocol();
  const download = useDownloadCopy();
  useLeaveCheck({ hasUnsaved: () => true, ask: useDiscardStageDialog() });
  // For the copy that is offered if the protocol is deleted now.
  usePublishedStageWork(
    useMemo(() => ({ stageId, read: () => work }), [stageId, work]),
  );
  const stored = useMemo(
    () => storedStageFields(protocol, stageId),
    [protocol, stageId],
  );

  return (
    <div className="max-w-5xl">
      <Heading level="h1" className="sr-only" {...routeFocusTargetProps}>
        {intl.formatMessage(messages.title)}
      </Heading>
      <TakenOverPage
        changes={besideDraft(work.changes, stored)}
        localization={protocol.localization}
        isStageChanged={false}
        rescuedFrom={stored === null ? 'removed' : 'addedAgain'}
        onDownload={() =>
          void download(work.protocol, protocol.assetManifest, summary.name)
        }
        onDiscard={onDiscard}
      />
    </div>
  );
}
