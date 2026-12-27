import { FilePlus, FolderOpen } from 'lucide-react';
import { type ReactNode, useId, useRef, useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Surface from '@codaco/fresco-ui/layout/Surface';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import ExternalLink from '@codaco/protocol-builder/display/ExternalLink';
import { routeFocusTargetProps } from '~/components/RouteFocus';
import { useMediaQuery } from '~/hooks/useMediaQuery';

import AllProtocolsDialog from './library/AllProtocolsDialog';
import { libraryMessages } from './library/libraryMessages';
import ProtocolInfoDialog from './library/ProtocolInfoDialog';
import ProtocolList from './library/ProtocolList';
import {
  type ProtocolLibraryActions,
  useProtocolRows,
} from './library/useProtocolRows';
import SampleCard from './SampleCard';

const messages = defineMessages({
  designYourNetworkInterview: {
    id: 'architect.home.startPanel.designYourNetworkInterview',
    defaultMessage: 'Design your network interview',
    description:
      'Main heading of the start screen for a researcher who has no saved protocols yet. A network interview is an interview about the people in a participant’s life and how they are connected.',
  },
  startWithATemplate: {
    id: 'architect.home.startPanel.startWithATemplate',
    defaultMessage: 'Start with a template or a blank protocol.',
    description:
      'Sentence under the main heading of the start screen for a researcher who has no saved protocols yet. The templates are cards beside it, and a button below it creates a blank protocol.',
  },
  welcomeBack: {
    id: 'architect.home.startPanel.welcomeBack',
    defaultMessage: 'Welcome back',
    description:
      'Main heading of the start screen for a researcher who has saved protocols on this device.',
  },
  createABlankProtocol: {
    id: 'architect.home.startPanel.createABlankProtocol',
    defaultMessage: 'Create a blank protocol',
    description:
      'Button on the start screen that opens the dialog for creating a new, empty protocol.',
  },
  openAProtocolFile: {
    id: 'architect.home.startPanel.openAProtocolFile',
    defaultMessage: 'Open a protocol file',
    description:
      "Button on the start screen that opens the computer's file picker to choose a protocol file (.netcanvas) to open.",
  },
  youCanAlsoDropAFile: {
    id: 'architect.home.startPanel.youCanAlsoDropAFile',
    defaultMessage:
      'You can also drop a .netcanvas file anywhere on this page.',
    description:
      'Hint under the buttons of the start screen: a protocol file can also be dragged onto the page to open it. The file extension .netcanvas is not translated.',
  },
  seeAllProtocols: {
    id: 'architect.home.startPanel.seeAllProtocols',
    defaultMessage:
      '{count, plural, one {See all # protocol} other {See all # protocols}}',
    description:
      'Button beside the heading “Your protocols” on the start screen, shown when the researcher has more protocols than the three or four that are listed. It opens a dialog with all of them. count is the number of all protocols, which is always more than three.',
  },
  manageProtocols: {
    id: 'architect.home.startPanel.manageProtocols',
    defaultMessage: 'Manage protocols',
    description:
      'Button beside the heading “Your protocols” on the start screen, shown when all of the researcher’s protocols are already listed. It opens a dialog that explains where protocols are stored and can remove all of them.',
  },
  aCompleteExample: {
    id: 'architect.home.startPanel.aCompleteExample',
    defaultMessage:
      'A complete example that introduces the main features of Network Canvas.',
    description:
      'Description on the card of the Sample Protocol on the start screen.',
  },
  includesExamplesOfEveryStageType: {
    id: 'architect.home.libraryPanel.includesExamplesOfEveryStageType',
    defaultMessage: 'Includes examples of every stage type',
    description:
      'Description on the card of the Development Protocol on the start screen; shown only in development builds of the app.',
  },
  findProtocolsSharedByOthers: {
    id: 'architect.home.startPanel.findProtocolsSharedByOthers',
    defaultMessage:
      'Find protocols shared by other researchers in the <ExternalLink>Protocol Gallery</ExternalLink>.',
    description:
      'Note at the bottom of the start screen. ExternalLink wraps the words Protocol Gallery, which link to the online gallery of protocols.',
  },
});

/** The most protocols that the panel lists itself, and in a short window. */
const RECENT_PROTOCOLS = 4;
const RECENT_PROTOCOLS_SHORT = 3;

/** The same height as the `short` variant. */
const SHORT_WINDOW = '(max-height: 760px)';
const TALL_WINDOW = '(min-height: 990px)';

// Rich-text tag renderers live at module scope so they keep one identity across
// renders (an inline arrow returning JSX is a component defined during render).
const renderProtocolGalleryLink = (chunks: ReactNode[]) => (
  <ExternalLink href="https://protocolgallery.networkcanvas.com/">
    {chunks}
  </ExternalLink>
);

type StartPanelProps = ProtocolLibraryActions & {
  onCreate: () => void;
  onOpenFile: () => void;
  onOpenSample: () => void;
  /** Open the Development Protocol; offered in development builds only. */
  onOpenDevProtocol: () => void;
};

/**
 * The researcher's own way in: a blank protocol, a file, the protocols that
 * they worked on, or the Sample Protocol. It is empty until the library counts
 * as loaded, because its title and buttons depend on whether there are any
 * saved protocols.
 */
const StartPanel = ({
  onCreate,
  onOpenFile,
  onOpenSample,
  onOpenDevProtocol,
  ...libraryActions
}: StartPanelProps) => {
  const intl = useAppIntl();
  const titleId = useId();
  const protocolsId = useId();
  const allProtocolsButton = useRef<HTMLButtonElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [showAll, setShowAll] = useState(false);
  const { rows, isLoaded, infoDialog } = useProtocolRows(libraryActions);
  const short = useMediaQuery(SHORT_WINDOW);
  const tall = useMediaQuery(TALL_WINDOW);

  const returning = rows.length > 0;
  // Otherwise the dialog would open by itself with the next saved protocol.
  if (showAll && !returning) setShowAll(false);
  const roomy = tall || !returning;
  const listed = short ? RECENT_PROTOCOLS_SHORT : RECENT_PROTOCOLS;
  const buttonSize = roomy && !short ? 'lg' : 'md';

  return (
    <div className="laptop:h-full laptop:min-h-0 laptop:pb-4 flex min-w-0 flex-col">
      {isLoaded && (
        <>
          <ScrollArea
            // Its fade is a plain colour, which would show on the paper.
            fade={false}
            aria-labelledby={titleId}
            nameWhenScrollableOnly
            viewportClassName="paper-fades laptop:ps-10 laptop:pe-6 flex flex-col gap-[clamp(14px,calc(9vh-57px),34px)] px-5 pt-[clamp(12px,2.6vh,30px)] pb-3"
          >
            <div className="flex flex-col gap-[clamp(6px,1.3vh,14px)]">
              <Heading
                ref={title}
                id={titleId}
                level="h1"
                variant={
                  tall
                    ? 'display-heading'
                    : short
                      ? 'default'
                      : 'section-heading'
                }
                margin="none"
                className="leading-[0.92] font-black tracking-tight text-balance"
                {...routeFocusTargetProps}
              >
                {intl.formatMessage(
                  returning
                    ? messages.welcomeBack
                    : messages.designYourNetworkInterview,
                )}
              </Heading>
              {!returning && (
                <Paragraph intent="lead" margin="none" className="text-balance">
                  {intl.formatMessage(messages.startWithATemplate)}
                </Paragraph>
              )}
            </div>

            <div className="flex flex-col gap-3">
              <Button
                color="primary"
                size={buttonSize}
                icon={<FilePlus />}
                onClick={onCreate}
                className="w-full"
              >
                {intl.formatMessage(messages.createABlankProtocol)}
              </Button>
              <Button
                size={buttonSize}
                icon={<FolderOpen />}
                onClick={onOpenFile}
                className="w-full"
              >
                {intl.formatMessage(messages.openAProtocolFile)}
              </Button>
              {!short && (
                <Paragraph
                  intent="smallText"
                  emphasis="muted"
                  margin="none"
                  className="text-balance"
                >
                  {intl.formatMessage(messages.youCanAlsoDropAFile)}
                </Paragraph>
              )}
            </div>

            {returning && (
              <section
                aria-labelledby={protocolsId}
                className="flex flex-col gap-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <Heading
                    id={protocolsId}
                    level="h4"
                    // oxlint-disable-next-line jsx-a11y/heading-has-content -- Heading renders its children into this element
                    render={<h2 />}
                    margin="none"
                  >
                    {intl.formatMessage(libraryMessages.yourProtocols)}
                  </Heading>
                  <Button
                    ref={allProtocolsButton}
                    variant="text"
                    size="sm"
                    aria-haspopup="dialog"
                    onClick={() => setShowAll(true)}
                  >
                    {rows.length > listed
                      ? intl.formatMessage(messages.seeAllProtocols, {
                          count: rows.length,
                        })
                      : intl.formatMessage(messages.manageProtocols)}
                  </Button>
                </div>
                <div className="-mx-2">
                  <ProtocolList
                    id="recent-protocols"
                    rows={rows.slice(0, listed)}
                    aria-labelledby={protocolsId}
                  />
                </div>
              </section>
            )}

            <div className="flex flex-col gap-3">
              <SampleCard
                name="Sample Protocol"
                description={
                  roomy
                    ? intl.formatMessage(messages.aCompleteExample)
                    : undefined
                }
                onOpen={onOpenSample}
              />
              {import.meta.env.DEV && (
                <SampleCard
                  name="Development Protocol"
                  description={
                    roomy
                      ? intl.formatMessage(
                          messages.includesExamplesOfEveryStageType,
                        )
                      : undefined
                  }
                  onOpen={onOpenDevProtocol}
                />
              )}
            </div>
          </ScrollArea>

          {/* On a laptop the note stays at the bottom of the window, beside
              the toolbar with Feedback in it. */}
          <footer className="laptop:ps-[calc(var(--architect-action-toolbar-width,9.5rem)+2.25rem)] laptop:pe-6 laptop:pt-2 shrink-0 px-5 pt-3">
            <Surface spacing="xs" shadow="sm" noContainer>
              <Paragraph
                intent="smallText"
                margin="none"
                className="text-balance"
              >
                {intl.formatMessage(messages.findProtocolsSharedByOthers, {
                  ExternalLink: renderProtocolGalleryLink,
                })}
              </Paragraph>
            </Surface>
          </footer>
        </>
      )}

      <AllProtocolsDialog
        open={showAll}
        onClose={() => setShowAll(false)}
        rows={rows}
        // The button goes with the last protocol, and then the title remains.
        finalFocus={() => allProtocolsButton.current ?? title.current}
      />
      <ProtocolInfoDialog {...infoDialog} />
    </div>
  );
};

export default StartPanel;
