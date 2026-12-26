'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import ProtocolSummaryPage from '@codaco/protocol-builder/summary/ProtocolSummaryPage';
import Link from '~/components/Link';
import { reviewPath } from '~/lib/protocol-editing/paths';

import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolMain from '../_shell/ProtocolMain';
import OlderSchemaNotice from './OlderSchemaNotice';
import { usePageLeaveCheck } from './usePageLeaveCheck';

const messages = defineMessages({
  title: {
    id: 'fresco.SummaryPage.title',
    defaultMessage: 'Summary',
    description:
      'Title of the page that shows a whole protocol in a form that can be printed.',
  },
  description: {
    id: 'fresco.SummaryPage.description',
    defaultMessage: 'The whole protocol, which you can print or save as a PDF.',
    description: 'Introduction below the title of the Summary page.',
  },
  review: {
    id: 'fresco.SummaryPage.review',
    defaultMessage: 'Review protocol',
    description:
      'Link from the Summary page to the page where a model of the researcher reviews the protocol.',
  },
});

export default function SummaryPage() {
  const intl = useAppIntl();
  const { summary, source, protocol } = useProtocol();
  usePageLeaveCheck();

  if (protocol === null) return <OlderSchemaNotice />;
  return (
    <ProtocolMain>
      <PageHeader
        className="max-w-5xl print:hidden"
        headerText={intl.formatMessage(messages.title)}
        subHeaderText={intl.formatMessage(messages.description)}
        actions={
          protocol.experiments?.protocolReview !== undefined && (
            <Link
              href={reviewPath(summary.lineageId, source)}
              className="[--link-underline-rest:100%_1px]"
            >
              {intl.formatMessage(messages.review)}
            </Link>
          )
        }
      />
      {/* The sheets keep the width of the paper, so a narrow window scrolls
          them sideways. In print, the first sheet begins at the top. */}
      <div className="overflow-x-auto print:overflow-visible print:[&>.protocol-summary-surface]:mt-0">
        <ProtocolSummaryPage showHeading={false} />
      </div>
    </ProtocolMain>
  );
}
