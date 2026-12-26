'use client';

import { Plus } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { mapItems } from '@codaco/protocol-builder/stagesMap/mapItems';
import StagesMap from '@codaco/protocol-builder/stagesMap/StagesMap';
import { useGuardedRouter } from '~/components/navigation/LeaveGuard';
import {
  chooseInterfacePath,
  skipLogicPath,
} from '~/lib/protocol-editing/paths';

import OlderSchemaNotice from '../_pages/OlderSchemaNotice';
import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolMain from '../_shell/ProtocolMain';

const messages = defineMessages({
  title: {
    id: 'fresco.StagesPage.title',
    defaultMessage: 'Stages',
    description: 'Title of the page with all stages of a protocol.',
  },
  addFirst: {
    id: 'fresco.StagesPage.addFirst',
    defaultMessage: 'Add the first stage',
    description:
      'Title of the page with the stages of a protocol when there are none yet.',
  },
  noStages: {
    id: 'fresco.StagesPage.noStages',
    defaultMessage: 'This protocol has no stages',
    description:
      'Title of the page with the stages of a protocol when there are none and the protocol cannot be changed.',
  },
  addFirstDescription: {
    id: 'fresco.StagesPage.addFirstDescription',
    defaultMessage:
      'Each stage is one screen of the interview. A finish stage is added after the first stage, because every path must end at one.',
    description:
      'Explains what a stage is, on the page with the stages of a protocol when there are none yet.',
  },
  add: {
    id: 'fresco.StagesPage.add',
    defaultMessage: 'Add stage',
    description: 'Button that adds the first stage of a protocol.',
  },
});

/** The first page of a protocol: all stages, in the order of the interview. */
export default function StagesPage({
  stageId,
}: Readonly<{ stageId: string | undefined }>) {
  const intl = useAppIntl();
  const { push } = useGuardedRouter();
  const { summary, source, protocol, readOnly, mapView } = useProtocol();
  const { lineageId } = summary;
  const addStage = (position: number) =>
    void push(chooseInterfacePath(lineageId, position));

  if (protocol === null) return <OlderSchemaNotice showsStagesLink={false} />;

  return (
    <ProtocolMain className="tablet-landscape:h-full tablet-landscape:p-0 max-tablet-landscape:flex-none h-[calc(100dvh-var(--protocol-covered-top)-var(--protocol-bar-height))] p-0">
      <Heading level="h1" className="sr-only" {...routeFocusTargetProps}>
        {intl.formatMessage(messages.title)}
      </Heading>
      {mapItems(protocol).length > 0 ? (
        <StagesMap
          protocol={protocol}
          startsAt={stageId}
          viewMemory={mapView}
          onAddStage={addStage}
          onOpenSkipLogic={(id) =>
            void push(skipLogicPath(lineageId, source, id))
          }
        />
      ) : (
        <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center px-4 pb-16 text-center">
          <Heading level="h2">
            {intl.formatMessage(
              readOnly ? messages.noStages : messages.addFirst,
            )}
          </Heading>
          {!readOnly && (
            <>
              <Paragraph>
                {intl.formatMessage(messages.addFirstDescription)}
              </Paragraph>
              <Button size="md" icon={<Plus />} onClick={() => addStage(0)}>
                {intl.formatMessage(messages.add)}
              </Button>
            </>
          )}
        </div>
      )}
    </ProtocolMain>
  );
}
