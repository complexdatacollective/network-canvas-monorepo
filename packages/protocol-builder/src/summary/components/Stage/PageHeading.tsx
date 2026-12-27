import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import type { LocalizedString } from '@codaco/protocol-validation';

import { SummaryText, useMultilingualSummary } from '../SummaryText.tsx';
import SectionFrame from './SectionFrame.tsx';
const messages = defineMessages({
  pageHeading: {
    id: 'protocolBuilder.protocolSummary.stage.pageHeading.pageHeading',
    defaultMessage: 'Page Heading',
    description:
      "Section heading in the printable protocol summary, above the heading text shown at the top of a stage's page, such as a Language Chooser's.",
  },
});

type PageHeadingProps = {
  heading?: LocalizedString | null;
};
const PageHeading = ({ heading = null }: PageHeadingProps) => {
  const intl = useAppIntl();
  const multilingual = useMultilingualSummary();
  if (!heading) {
    return null;
  }
  return (
    <SectionFrame title={intl.formatMessage(messages.pageHeading)}>
      {multilingual ? (
        <SummaryText value={heading} />
      ) : (
        <Heading level="h2">
          <SummaryText value={heading} />
        </Heading>
      )}
    </SectionFrame>
  );
};
export default PageHeading;
