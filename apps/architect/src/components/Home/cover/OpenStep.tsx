import { FolderOpen } from 'lucide-react';
import { motion } from 'motion/react';
import { useId } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import Heading from '@codaco/fresco-ui/typography/Heading';
import type { LibraryStatus } from '~/hooks/useProtocolLibrary';

import ProtocolsPanel from '../library/ProtocolsPanel';
import type { ProtocolRowItem } from '../library/useProtocolRows';
import { useStartScreenMotion } from '../useStartScreenMotion';
import Choice from './Choice';
import FileFolder from './FileFolder';
import Step from './Step';

const messages = defineMessages({
  openAProtocol: {
    id: 'architect.home.openStep.openAProtocol',
    defaultMessage: 'Open a protocol',
    description:
      'Title of the page of the start screen that lists the saved protocols, beside a card that opens a protocol file.',
  },
  yourProtocols: {
    id: 'architect.home.openStep.yourProtocols',
    defaultMessage: 'Your protocols',
    description:
      'Heading above the list of the protocols that are saved on this device, on the page “Open a protocol” of the start screen.',
  },
  chooseAFile: {
    id: 'architect.home.openStep.chooseAFile',
    defaultMessage: 'Choose a file',
    description:
      "Title of the large card on the page “Open a protocol” of the start screen. The card opens the computer's file picker to choose a protocol file (.netcanvas).",
  },
  openANetcanvasFile: {
    id: 'architect.home.openStep.openANetcanvasFile',
    defaultMessage:
      'Open a .netcanvas file from this device, or drop one anywhere on this page.',
    description:
      'Description on the card “Choose a file” of the start screen. The file extension .netcanvas is not translated.',
  },
});

type OpenStepProps = {
  rows: ProtocolRowItem[];
  status: LibraryStatus;
  onReadAgain: () => void;
  onOpenFile: () => void;
  onBack: () => void;
};

/** The saved protocols, and the way to open one from a file. */
const OpenStep = ({
  rows,
  status,
  onReadAgain,
  onOpenFile,
  onBack,
}: OpenStepProps) => {
  const intl = useAppIntl();
  const titleId = useId();
  const { group, slide } = useStartScreenMotion();
  return (
    <Step
      title={intl.formatMessage(messages.openAProtocol)}
      onBack={onBack}
      // On a phone the page scrolls, and not the list in it. In a larger window
      // it scrolls where the list would have almost no room.
      className="tablet-portrait:h-full tablet-portrait:min-h-212 tablet-landscape:min-h-152 min-h-full gap-[clamp(1.25rem,4cqh,2.5rem)]"
    >
      <motion.div
        variants={group()}
        className="tablet-landscape:grid-cols-[4fr_8fr] tablet-landscape:grid-rows-1 grid min-h-0 flex-1 grid-rows-[10.5rem_minmax(0,1fr)] items-start gap-5 text-[clamp(1rem,1.2cqw,1.25rem)]"
      >
        <Choice
          icon={<FolderOpen />}
          title={intl.formatMessage(messages.chooseAFile)}
          description={intl.formatMessage(messages.openANetcanvasFile)}
          onChoose={onOpenFile}
          hasDrawingBeside
          className="tablet-landscape:[--art-height:min(64cqh,86cqw)] size-full bg-[color-mix(in_oklab,var(--cut-b)_24%,var(--cut-table))] [--art-height:max(min(64cqh,86cqw),9rem)] [--shadow-strength:0.26]"
        >
          <FileFolder />
        </Choice>
        <MotionSurface
          variants={slide()}
          spacing="none"
          noContainer
          // As high as the list, up to the height of the page.
          className="flex max-h-full min-h-0 flex-col rounded-[28px] p-4 pt-6"
        >
          <Heading
            id={titleId}
            level="h2"
            margin="none"
            className="shrink-0 px-2 pb-3"
          >
            {intl.formatMessage(messages.yourProtocols)}
          </Heading>
          <ProtocolsPanel
            rows={rows}
            status={status}
            onReadAgain={onReadAgain}
            labelledBy={titleId}
          />
        </MotionSurface>
      </motion.div>
    </Step>
  );
};

export default OpenStep;
