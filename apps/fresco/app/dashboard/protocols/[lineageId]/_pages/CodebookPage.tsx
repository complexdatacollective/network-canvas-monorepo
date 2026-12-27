'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import Codebook from '@codaco/protocol-builder/codebookPage/CodebookPage';
import { readCodebookLink } from '@codaco/protocol-builder/display/codebookLinks';
import { hostBarsStyle } from '@codaco/protocol-builder/fields/hostBars';

import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolMain from '../_shell/ProtocolMain';
import OlderSchemaNotice from './OlderSchemaNotice';
import { usePageLeaveCheck } from './usePageLeaveCheck';
import { usePageLink } from './usePageLink';

const messages = defineMessages({
  title: {
    id: 'fresco.CodebookPage.title',
    defaultMessage: 'Codebook',
    description:
      'Title of the page with the node types, edge types and attributes of a protocol.',
  },
  description: {
    id: 'fresco.CodebookPage.description',
    defaultMessage:
      'The attributes recorded for the participant, each node and each edge.',
    description: 'Introduction below the title of the Codebook page.',
  },
});

export default function CodebookPage() {
  const intl = useAppIntl();
  const { protocol } = useProtocol();
  const { params, drop } = usePageLink('codebook');
  usePageLeaveCheck();

  if (protocol === null) return <OlderSchemaNotice />;
  return (
    <ProtocolMain>
      <PageHeader
        // Over what the toolbar of the codebook covers above itself.
        className="relative z-5 max-w-3xl"
        headerText={intl.formatMessage(messages.title)}
        subHeaderText={intl.formatMessage(messages.description)}
      />
      <div
        className="mt-10"
        style={hostBarsStyle({
          top: 'var(--protocol-covered-top)',
          bottom: 'var(--protocol-covered-bottom)',
        })}
      >
        <Codebook
          showHeading={false}
          layout="toolbar"
          undoScope="whileEditing"
          link={readCodebookLink(params)}
          onLinkClosed={drop}
        />
      </div>
    </ProtocolMain>
  );
}
