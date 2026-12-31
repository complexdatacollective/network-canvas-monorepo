import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';

import type { UndoScope } from '../codebookPage/useCodebookDeletion.tsx';
import { documentationLinks } from '../display/documentationLinks.ts';
import ExternalLink from '../display/ExternalLink.tsx';
import { ReadOnlyReason } from '../host/ReadOnlyReason.tsx';
import PageHeading from '../pageHeading/PageHeading.tsx';
import ResourceLibrary from './ResourceLibrary.tsx';
import UnusedResourcesAlert from './UnusedResourcesAlert.tsx';

// Rich-text tag renderers live at module scope so they keep one identity across
// renders (an inline arrow returning JSX is a component defined during render).
const renderResourcesLink = (chunks: ReactNode[]) => (
  <ExternalLink href={documentationLinks.resources}>{chunks}</ExternalLink>
);

const additionalMessages = defineMessages({
  importExternalDataResourcesToUse: {
    id: 'protocolBuilder.additional.pages.assetsPage.importExternalDataResourcesToUse',
    defaultMessage:
      'Import external data resources to use in your protocol — images, video, audio, or network data. See our <ExternalLink> documentation </ExternalLink> for more information.',
    description:
      'Introductory text under the heading of the Resource Library page. The <ExternalLink> tag wraps the words that link to the documentation about resources (uploaded files).',
  },
});
const messages = defineMessages({
  resourceLibrary: {
    id: 'protocolBuilder.pages.assetsPage.resourceLibrary',
    defaultMessage: 'Resource Library',
    description:
      'Heading of the Resource Library page, where the researcher manages uploaded resource files (images, video, audio, network data) used by the protocol.',
  },
});

type ResourcesPageProps = Readonly<{
  undoScope: UndoScope;
  /** The resource that a link leads to, which is shown at once. */
  linkedId?: string;
  /** Called when that resource is closed, so that the host can drop the link. */
  onLinkClosed?: () => void;
  /**
   * Whether the page has its own heading and introduction, which a host may
   * show itself.
   */
  showHeading?: boolean;
}>;

/** The files and API keys of the protocol, and where they are added. */
export default function ResourcesPage({
  undoScope,
  linkedId,
  onLinkClosed,
  showHeading = true,
}: ResourcesPageProps) {
  const intl = useAppIntl();
  return (
    <ReadOnlyReason>
      {showHeading && (
        <PageHeading
          title={intl.formatMessage(messages.resourceLibrary)}
          description={intl.formatMessage(
            additionalMessages.importExternalDataResourcesToUse,
            { ExternalLink: renderResourcesLink },
          )}
        />
      )}
      <div className="mx-auto mb-10 w-full max-w-7xl">
        <EnclosingHeadingLevel level="h1">
          <UnusedResourcesAlert />
          <ResourceLibrary
            undoScope={undoScope}
            linkedId={linkedId}
            onLinkClosed={onLinkClosed}
          />
        </EnclosingHeadingLevel>
      </div>
    </ReadOnlyReason>
  );
}
