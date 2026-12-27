import { FilePlus, FolderOpen } from 'lucide-react';
import { motion } from 'motion/react';
import { type ReactNode, useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import { ScrollArea } from '@codaco/fresco-ui/ScrollArea';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import ExternalLink from '@codaco/protocol-builder/display/ExternalLink';
import { routeFocusTargetProps } from '~/components/RouteFocus';
import { useMediaQuery } from '~/hooks/useMediaQuery';

import SampleCard from './SampleCard';
import SwappedText from './SwappedText';
import { useStartScreenMotion } from './useStartScreenMotion';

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
  openAProtocolOrStart: {
    id: 'architect.home.startPanel.openAProtocolOrStart',
    defaultMessage: 'Open one of your protocols, or start a new one.',
    description:
      'Sentence under the main heading of the start screen for a researcher who has saved protocols. The protocols are listed beside it, and a button below it creates a blank protocol.',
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
      'Note below the card of the Sample Protocol on the start screen. ExternalLink wraps the words Protocol Gallery, which link to the online gallery of protocols.',
  },
});

// Rich-text tag renderers live at module scope so they keep one identity across
// renders (an inline arrow returning JSX is a component defined during render).
const renderProtocolGalleryLink = (chunks: ReactNode[]) => (
  <ExternalLink href="https://protocolgallery.networkcanvas.com/">
    {chunks}
  </ExternalLink>
);

/** The same height as the `short` variant. */
const SHORT_WINDOW = '(max-height: 760px)';

type StartPanelProps = {
  /** Whether the researcher has saved protocols. */
  returning: boolean;
  onCreate: () => void;
  onOpenFile: () => void;
  onOpenSample: () => void;
  /** Open the Development Protocol; offered in development builds only. */
  onOpenDevProtocol: () => void;
};

/** The ways into a protocol: a blank one, a file, or the Sample Protocol. */
const StartPanel = ({
  returning,
  onCreate,
  onOpenFile,
  onOpenSample,
  onOpenDevProtocol,
}: StartPanelProps) => {
  const intl = useAppIntl();
  const titleId = useId();
  const { group, rise, layout, layoutTransition } = useStartScreenMotion();
  const short = useMediaQuery(SHORT_WINDOW);
  const visit = returning ? 'returning' : 'first';
  // The parts below the heading move when the wording above takes more lines.
  const part = { variants: rise(), layout, transition: layoutTransition };

  return (
    <ScrollArea
      aria-labelledby={titleId}
      nameWhenScrollableOnly
      // The margin leaves room for the shadows and the focus rings, which the
      // area would cut off.
      className="-mx-4"
      viewportClassName="px-4 pb-4"
    >
      <motion.div
        variants={group()}
        initial="hidden"
        animate="visible"
        className="flex flex-col gap-[clamp(1rem,3vh,2rem)]"
      >
        <div className="flex flex-col gap-3">
          <motion.div variants={rise()}>
            <Heading
              id={titleId}
              level="h1"
              variant={short ? 'default' : 'section-heading'}
              margin="none"
              className="relative leading-none font-black tracking-tight text-balance"
              {...routeFocusTargetProps}
            >
              <SwappedText version={visit}>
                {intl.formatMessage(
                  returning
                    ? messages.welcomeBack
                    : messages.designYourNetworkInterview,
                )}
              </SwappedText>
            </Heading>
          </motion.div>
          <motion.div {...part}>
            <Paragraph
              intent="lead"
              margin="none"
              className="relative text-balance"
            >
              <SwappedText version={visit}>
                {intl.formatMessage(
                  returning
                    ? messages.openAProtocolOrStart
                    : messages.startWithATemplate,
                )}
              </SwappedText>
            </Paragraph>
          </motion.div>
        </div>

        <div className="tablet-portrait:max-laptop:grid-cols-2 grid gap-3">
          <motion.div {...part}>
            <Button
              color="primary"
              size={short ? 'md' : 'lg'}
              icon={<FilePlus />}
              onClick={onCreate}
              className="w-full"
            >
              {intl.formatMessage(messages.createABlankProtocol)}
            </Button>
          </motion.div>
          <motion.div {...part}>
            <Button
              size={short ? 'md' : 'lg'}
              icon={<FolderOpen />}
              onClick={onOpenFile}
              className="w-full"
            >
              {intl.formatMessage(messages.openAProtocolFile)}
            </Button>
          </motion.div>
          <motion.div {...part} className="col-span-full">
            <Paragraph
              intent="smallText"
              emphasis="muted"
              margin="none"
              className="text-balance"
            >
              {intl.formatMessage(messages.youCanAlsoDropAFile)}
            </Paragraph>
          </motion.div>
        </div>

        <div className="tablet-portrait:max-laptop:auto-cols-fr tablet-portrait:max-laptop:grid-flow-col grid gap-3">
          <motion.div {...part}>
            <SampleCard
              name="Sample Protocol"
              description={intl.formatMessage(messages.aCompleteExample)}
              onOpen={onOpenSample}
            />
          </motion.div>
          {import.meta.env.DEV && (
            <motion.div {...part}>
              <SampleCard
                name="Development Protocol"
                description={intl.formatMessage(
                  messages.includesExamplesOfEveryStageType,
                )}
                onOpen={onOpenDevProtocol}
              />
            </motion.div>
          )}
        </div>

        <motion.div {...part}>
          <Paragraph intent="smallText" margin="none" className="text-balance">
            {intl.formatMessage(messages.findProtocolsSharedByOthers, {
              ExternalLink: renderProtocolGalleryLink,
            })}
          </Paragraph>
        </motion.div>
      </motion.div>
    </ScrollArea>
  );
};

export default StartPanel;
