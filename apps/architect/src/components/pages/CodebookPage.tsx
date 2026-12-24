import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'wouter';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { readCodebookLink } from '@codaco/protocol-builder/display/codebookLinks';
import Codebook from '~/components/Codebook/Codebook';
import { routeFocusTargetProps } from '~/components/RouteFocus';

const messages = defineMessages({
  codebook: {
    id: 'architect.pages.codebookPage.codebook',
    defaultMessage: 'Codebook',
    description:
      'Heading of the Codebook page of Architect, read by the researcher. The page lists the ego, the node types and edge types of the protocol with their attributes, and the layouts (named sets of node positions) of the protocol.',
  },
});

const CodebookPage = () => {
  const intl = useAppIntl();
  const [searchParams, setSearchParams] = useSearchParams();
  const link = useMemo(() => readCodebookLink(searchParams), [searchParams]);

  const handleCloseLink = useCallback(() => {
    setSearchParams({}, { replace: true });
  }, [setSearchParams]);

  return (
    // The table is as wide as the navigation bar, which other pages are not:
    // it needs the room for its columns.
    <div className="phone-landscape:px-7 px-5">
      <div className="mx-auto w-full max-w-332">
        <Heading level="h1" {...routeFocusTargetProps}>
          {intl.formatMessage(messages.codebook)}
        </Heading>
        <Codebook link={link} onLinkClosed={handleCloseLink} />
      </div>
    </div>
  );
};

export default CodebookPage;
