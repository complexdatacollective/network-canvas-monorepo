import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import PageHeading from '@codaco/protocol-builder/pageHeading/PageHeading';
import ProtocolSummaryPage from '@codaco/protocol-builder/summary/ProtocolSummaryPage';
import { pageInsetClasses } from '~/components/ProjectNav/pageInset';
import { cx } from '~/utils/cva';
import { PAGE_BARS } from '~/utils/pageBars';

const messages = defineMessages({
  protocolSummary: {
    id: 'architect.pages.summaryPage.protocolSummary',
    defaultMessage: 'Protocol Summary',
    description:
      'Heading of the Protocol Summary page, a printable overview of the whole protocol.',
  },
  belowIsAComprehensiveSummaryOf: {
    id: 'architect.pages.summaryPage.belowIsAComprehensiveSummaryOf',
    defaultMessage:
      'Below is a comprehensive summary of your protocol configuration, including all stages, codebook, and assets.',
    description:
      'Introductory text under the heading of the Protocol Summary page. Describes what the summary contains: stages, codebook and resources (assets).',
  },
});

const SummaryPage = () => {
  const intl = useAppIntl();
  return (
    <div className="w-full" style={PAGE_BARS}>
      <div className={cx(pageInsetClasses, 'w-full print:hidden')}>
        <PageHeading
          title={intl.formatMessage(messages.protocolSummary)}
          description={intl.formatMessage(
            messages.belowIsAComprehensiveSummaryOf,
          )}
          // The first sheet of the summary has a margin of its own above it.
          className="pb-0"
        />
      </div>
      {/* The summary is a document on paper: light in the dark theme too, and
          printed as it is seen. The colors that a parent publishes for what is
          inside it are published again, because those of the page are dark. */}
      <div
        data-theme="light"
        className="text-text publish-colors [--scoped-bg:var(--background)]"
      >
        <ProtocolSummaryPage />
      </div>
    </div>
  );
};

export default SummaryPage;
