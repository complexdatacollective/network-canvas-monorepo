'use client';

import { Printer } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import ProtocolSummaryPage from '@codaco/protocol-builder/summary/ProtocolSummaryPage';
import { usePrintProtocol } from '@codaco/protocol-builder/summary/usePrintProtocol';
import GuardedLink from '~/components/navigation/GuardedLink';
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
  print: {
    id: 'fresco.SummaryPage.print',
    defaultMessage: 'Print',
    description:
      'Button that prints the summary of a protocol or saves it as a PDF. Print is a verb.',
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
  const { print } = usePrintProtocol();
  usePageLeaveCheck();

  if (protocol === null) return <OlderSchemaNotice />;
  return (
    <ProtocolMain>
      <PageHeader
        className="max-w-5xl print:hidden"
        headerText={intl.formatMessage(messages.title)}
        subHeaderText={intl.formatMessage(messages.description)}
        actions={
          <>
            {protocol.experiments?.protocolReview !== undefined && (
              <GuardedLink
                href={reviewPath(summary.lineageId, source)}
                className="focusable text-link me-2 rounded-xs font-bold underline underline-offset-2"
              >
                {intl.formatMessage(messages.review)}
              </GuardedLink>
            )}
            <Button color="primary" icon={<Printer />} onClick={print}>
              {intl.formatMessage(messages.print)}
            </Button>
          </>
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
