'use client';

import { type ReactNode, useEffect, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Section from '@codaco/fresco-ui/Section';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import { ProtocolDetailsFields } from '@codaco/protocol-builder/details/ProtocolDetailsCard';
import GuardedLink from '~/components/navigation/GuardedLink';
import { mapItems, stagesOf } from '~/lib/protocol-editing/map/mapItems';
import { protocolPath } from '~/lib/protocol-editing/paths';

import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolMain from '../_shell/ProtocolMain';
import ExperimentalFeatures from './ExperimentalFeatures';
import OlderSchemaNotice from './OlderSchemaNotice';
import { usePageLeaveCheck } from './usePageLeaveCheck';

const messages = defineMessages({
  title: {
    id: 'fresco.DetailsPage.title',
    defaultMessage: 'Details',
    description:
      'Title of the page with the name, the description and the experimental features of a protocol.',
  },
  description: {
    id: 'fresco.DetailsPage.description',
    defaultMessage:
      'The name and description of the protocol, and its experimental features.',
    description: 'Introduction below the title of the Details page.',
  },
  nameTitle: {
    id: 'fresco.DetailsPage.nameTitle',
    defaultMessage: 'Name and description',
    description:
      'Title of the section where a researcher changes the name and the description of a protocol.',
  },
  nameDescription: {
    id: 'fresco.DetailsPage.nameDescription',
    defaultMessage:
      'Your team sees these in Fresco. They are also saved in the protocol file.',
    description:
      'Explains who sees the name and the description of a protocol, below the title of the section where they are changed.',
  },
  aboutDraft: {
    id: 'fresco.DetailsPage.aboutDraft',
    defaultMessage: 'About this draft',
    description:
      'Title of the section with facts about the draft of a protocol, such as its number of stages.',
  },
  aboutVersion: {
    id: 'fresco.DetailsPage.aboutVersion',
    defaultMessage: 'About this version',
    description:
      'Title of the section with facts about a published version of a protocol, such as its number of stages.',
  },
  contents: {
    id: 'fresco.DetailsPage.contents',
    defaultMessage: 'Contents',
    description:
      'Label above the number of stages of a protocol, in the section with facts about it.',
  },
  stages: {
    id: 'fresco.DetailsPage.stages',
    defaultMessage: '{count, plural, one {# stage} other {# stages}}',
    description: 'Number of stages of a protocol.',
  },
  codebook: {
    id: 'fresco.DetailsPage.codebook',
    defaultMessage: 'Codebook',
    description:
      'Label above the numbers of node types and edge types of a protocol, in the section with facts about it.',
  },
  types: {
    id: 'fresco.DetailsPage.types',
    defaultMessage:
      '{nodeTypes, plural, one {# node type} other {# node types}}, {edgeTypes, plural, one {# edge type} other {# edge types}}',
    description:
      'Numbers of node types and edge types of a protocol. The words are a link to the codebook.',
  },
  schema: {
    id: 'fresco.DetailsPage.schema',
    defaultMessage: 'Schema version',
    description:
      'Label above the number of the protocol format that a protocol uses.',
  },
  connection: {
    id: 'fresco.DetailsPage.connection',
    defaultMessage: 'Connection',
    description:
      'Label above “Internet required”, in the section with facts about a protocol.',
  },
  internetRequired: {
    id: 'fresco.DetailsPage.internetRequired',
    defaultMessage: 'Internet required',
    description:
      'Shown when a protocol has a stage with an online map, which cannot be used without an internet connection.',
  },
});

const Fact = ({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) => (
  <div className="min-w-0">
    <dt className="text-text/70 text-sm">{label}</dt>
    <dd className="mt-1 font-bold">{children}</dd>
  </div>
);

export default function DetailsPage() {
  const intl = useAppIntl();
  const { summary, source, protocol } = useProtocol();
  usePageLeaveCheck();

  // A link can lead to one section (`FrescoPlace.part`). It is looked for in
  // this page, because the page of another version can still be in the document.
  const sections = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const part = window.location.hash.slice(1);
    if (part !== 'name' && part !== 'experiments') return;
    sections.current?.querySelector<HTMLElement>(`#${part}`)?.focus();
  }, []);

  if (protocol === null) return <OlderSchemaNotice />;
  const { codebook, stages } = protocol;
  return (
    <ProtocolMain>
      <PageHeader
        className="max-w-3xl"
        headerText={intl.formatMessage(messages.title)}
        subHeaderText={intl.formatMessage(messages.description)}
      />
      <div ref={sections} className="mt-10 max-w-5xl">
        <EnclosingHeadingLevel level="h1">
          <Section
            id="name"
            title={intl.formatMessage(messages.nameTitle)}
            description={intl.formatMessage(messages.nameDescription)}
          >
            <ProtocolDetailsFields />
          </Section>
          <ExperimentalFeatures id="experiments" protocol={protocol} />
          <Section
            title={intl.formatMessage(
              source === 'draft' ? messages.aboutDraft : messages.aboutVersion,
            )}
          >
            <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-6">
              <Fact label={intl.formatMessage(messages.contents)}>
                {intl.formatMessage(messages.stages, {
                  count: stagesOf(mapItems(protocol)).length,
                })}
              </Fact>
              <Fact label={intl.formatMessage(messages.codebook)}>
                <GuardedLink
                  href={protocolPath(summary.lineageId, source, {
                    page: 'codebook',
                  })}
                  className="focusable text-link rounded-xs underline underline-offset-2"
                >
                  {intl.formatMessage(messages.types, {
                    nodeTypes: Object.keys(codebook.node ?? {}).length,
                    edgeTypes: Object.keys(codebook.edge ?? {}).length,
                  })}
                </GuardedLink>
              </Fact>
              <Fact label={intl.formatMessage(messages.schema)}>
                {intl.formatNumber(protocol.schemaVersion)}
              </Fact>
              {stages.some(({ type }) => type === 'Geospatial') && (
                <Fact label={intl.formatMessage(messages.connection)}>
                  {intl.formatMessage(messages.internetRequired)}
                </Fact>
              )}
            </dl>
          </Section>
        </EnclosingHeadingLevel>
      </div>
    </ProtocolMain>
  );
}
