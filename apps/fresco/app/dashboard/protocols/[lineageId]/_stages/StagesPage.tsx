'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { mapItems } from '@codaco/protocol-builder/stagesMap/mapItems';
import NoStages from '@codaco/protocol-builder/stagesMap/NoStages';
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
});

/** The first page of a protocol: all stages, in the order of the interview. */
export default function StagesPage({
  stageId,
}: Readonly<{ stageId: string | undefined }>) {
  const intl = useAppIntl();
  const { push } = useGuardedRouter();
  const { summary, source, protocol, mapView } = useProtocol();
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
        <NoStages onAdd={() => addStage(0)} />
      )}
    </ProtocolMain>
  );
}
