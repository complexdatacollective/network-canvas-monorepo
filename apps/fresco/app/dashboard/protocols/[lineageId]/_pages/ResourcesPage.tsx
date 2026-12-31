'use client';

import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import { documentationLinks } from '@codaco/protocol-builder/display/documentationLinks';
import ExternalLink from '@codaco/protocol-builder/display/ExternalLink';
import Resources from '@codaco/protocol-builder/resourcesPage/ResourcesPage';

import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolMain from '../_shell/ProtocolMain';
import OlderSchemaNotice from './OlderSchemaNotice';
import { usePageLeaveCheck } from './usePageLeaveCheck';
import { usePageLink } from './usePageLink';

const messages = defineMessages({
  title: {
    id: 'fresco.ResourcesPage.title',
    defaultMessage: 'Resources',
    description:
      'Title of the page with the files and API keys that a protocol uses.',
  },
  description: {
    id: 'fresco.ResourcesPage.description',
    defaultMessage:
      'Files and keys that the stages use. See the <documentation>documentation</documentation> for more information.',
    description:
      'Introduction below the title of the Resources page. The tag makes a link to the documentation about resources; keep the tag around the words that name the documentation.',
  },
});

const renderDocumentation = (chunks: ReactNode[]) => (
  <ExternalLink href={documentationLinks.resources}>{chunks}</ExternalLink>
);

export default function ResourcesPage() {
  const intl = useAppIntl();
  const { protocol } = useProtocol();
  const { params, drop } = usePageLink('resources');
  usePageLeaveCheck();

  if (protocol === null) return <OlderSchemaNotice />;
  return (
    <ProtocolMain>
      <PageHeader
        className="max-w-3xl"
        headerText={intl.formatMessage(messages.title)}
        subHeaderText={intl.formatMessage(messages.description, {
          documentation: renderDocumentation,
        })}
      />
      <div className="mt-10">
        <Resources
          showHeading={false}
          undoScope="whileEditing"
          linkedId={params.get('resource') ?? undefined}
          onLinkClosed={drop}
        />
      </div>
    </ProtocolMain>
  );
}
