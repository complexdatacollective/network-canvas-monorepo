import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import PageHeading from '../pageHeading/PageHeading.tsx';
import Codebook, { type CodebookProps } from './Codebook.tsx';

const messages = defineMessages({
  codebook: {
    id: 'protocolBuilder.pages.codebookPage.codebook',
    defaultMessage: 'Codebook',
    description:
      'Heading of the Codebook page, read by the researcher. The page lists the ego, the node types and edge types of the protocol with their attributes, and the layouts (named sets of node positions) of the protocol.',
  },
});

type CodebookPageProps = CodebookProps &
  Readonly<{
    /** Whether the page has its own heading, which a host may show itself. */
    showHeading?: boolean;
  }>;

export default function CodebookPage({
  showHeading = true,
  ...props
}: CodebookPageProps) {
  const intl = useAppIntl();
  return (
    <>
      {showHeading && (
        <PageHeading
          title={intl.formatMessage(messages.codebook)}
          className="max-w-none pb-8"
        />
      )}
      <Codebook {...props} />
    </>
  );
}
