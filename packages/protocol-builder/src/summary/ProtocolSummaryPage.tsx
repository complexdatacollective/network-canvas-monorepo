import { useEffect, useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import Heading from '@codaco/fresco-ui/typography/Heading';
import { protocolAsShown } from '@codaco/protocol-builder-core/derived/translationRows';

import {
  useEditorHost,
  useEditorProtocol,
} from '../host/EditorHostProvider.tsx';
import { ProtocolBuilder } from '../ProtocolBuilder.tsx';
import AssetManifest from './components/AssetManifest.tsx';
import Codebook from './components/Codebook.tsx';
import Contents from './components/Contents.tsx';
import Cover from './components/Cover.tsx';
import InterfaceText from './components/InterfaceText.tsx';
import PrintedPage from './components/PrintedPage.tsx';
import Stages from './components/Stages.tsx';
import SummaryContext from './components/SummaryContext.tsx';
import { getCodebookIndex } from './helpers.ts';

const messages = defineMessages({
  heading: {
    id: 'protocolBuilder.protocolSummary.page.heading',
    defaultMessage: 'Protocol Summary',
    description:
      'Heading of the Protocol Summary page, a printable overview of the whole protocol.',
  },
});

type ProtocolSummaryPageProps = Readonly<{
  /** Whether the page has its own heading, which a host may show itself. */
  showHeading?: boolean;
}>;

/**
 * The printable summary of the open protocol. The host loads
 * `protocol-summary.css` and hides its own bars in print.
 */
export default function ProtocolSummaryPage({
  showHeading = true,
}: ProtocolSummaryPageProps) {
  const intl = useAppIntl();
  const { adapter, protocol: source } = useEditorHost();
  const protocolId = useSyncExternalStore(
    source.subscribe,
    () => source.getSnapshot().protocolId,
    () => source.getSnapshot().protocolId,
  );
  // The protocol with the wording a participant is shown written out, so the
  // summary prints Network Canvas's wording where the protocol holds none.
  const protocol = useEditorProtocol(protocolAsShown);
  const index = getCodebookIndex(protocol);

  // Toggle a document-level class so the stylesheet can switch <html> and
  // <body> into the summary "paged" layout. The class name avoids `print`
  // because Tailwind's `print:` variant makes that token noisy to grep for.
  useEffect(() => {
    document.documentElement.classList.add('summary-view');
    return () => {
      document.documentElement.classList.remove('summary-view');
    };
  }, []);

  return (
    <ProtocolBuilder adapter={adapter} protocolId={protocolId}>
      <SummaryContext.Provider
        value={{ protocol, protocolName: protocol.name, index }}
      >
        {showHeading && (
          <Heading
            level="h1"
            className="print:hidden"
            {...routeFocusTargetProps}
          >
            {intl.formatMessage(messages.heading)}
          </Heading>
        )}
        {/* Attribute pills, each alone in a table cell, are drawn smaller. A
          pill in a line of text is left alone: it is already sized to the
          text, and a transform would leave its full width blank beside it. */}
        <div className="protocol-summary-surface mt-6 [&_.variable-pill:not([data-variable-pill-size=inline])]:origin-left [&_.variable-pill:not([data-variable-pill-size=inline])]:scale-[0.8] rtl:[&_.variable-pill:not([data-variable-pill-size=inline])]:origin-right">
          <PrintedPage first>
            <Cover />
          </PrintedPage>
          <PrintedPage>
            <Contents />
          </PrintedPage>

          <Stages />
          <Codebook />
          <AssetManifest />
          <InterfaceText />
        </div>
      </SummaryContext.Provider>
    </ProtocolBuilder>
  );
}
