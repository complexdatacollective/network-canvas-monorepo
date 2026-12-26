import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { hostBarsStyle } from '@codaco/protocol-builder/fields/hostBars';
import ProtocolSummaryPage from '@codaco/protocol-builder/summary/ProtocolSummaryPage';
import PageHeading from '~/components/ProjectNav/PageHeading';
import { pageInsetClasses } from '~/components/ProjectNav/pageInset';
import { ACTION_TOOLBAR_REACH_VARIABLE } from '~/utils/actionToolbarReach';
import { cx } from '~/utils/cva';
import { NAV_HEIGHT_VARIABLE } from '~/utils/navHeight';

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

const BARS = hostBarsStyle({
  top: `var(${NAV_HEIGHT_VARIABLE})`,
  bottom: `var(${ACTION_TOOLBAR_REACH_VARIABLE}, 6rem)`,
});

const SummaryPage = () => {
  const intl = useAppIntl();
  return (
    <div className="w-full" style={BARS}>
      <div className={cx(pageInsetClasses, 'w-full print:hidden')}>
        <PageHeading
          title={intl.formatMessage(messages.protocolSummary)}
          description={intl.formatMessage(
            messages.belowIsAComprehensiveSummaryOf,
          )}
        />
      </div>
      <ProtocolSummaryPage showHeading={false} />
    </div>
  );
};

export default SummaryPage;
