import { FilePlus, FolderOpen, Shapes } from 'lucide-react';
import { motion } from 'motion/react';
import { useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { routeFocusTargetProps } from '~/components/RouteFocus';
import { cx } from '~/utils/cva';

import { useCardParallax } from '../templates/useCardParallax';
import { useStartScreenMotion } from '../useStartScreenMotion';
import ChoiceTile from './ChoiceTile';
import Compasses from './Compasses';
import { MEASURE } from './StartPage';

const messages = defineMessages({
  designYourNetworkInterview: {
    id: 'architect.home.cover.designYourNetworkInterview',
    defaultMessage: 'Design your network interview',
    description:
      'Large line under the name Architect on the start screen. A network interview is an interview about the people in a participant’s life and how they are connected.',
  },
  createANewProtocol: {
    id: 'architect.home.cover.createANewProtocol',
    defaultMessage: 'Create a new protocol',
    description:
      'Main button of the start screen. It opens a page on which the researcher chooses to start from scratch or to use a template.',
  },
  openAnExistingProtocol: {
    id: 'architect.home.cover.openAnExistingProtocol',
    defaultMessage: 'Open an existing protocol',
    description:
      'Button of the start screen. It opens a page with the saved protocols and a button to choose a protocol file.',
  },
  youCanAlsoDropAFile: {
    id: 'architect.home.cover.youCanAlsoDropAFile',
    defaultMessage:
      'You can also drop a .netcanvas file anywhere on this page.',
    description:
      'Hint under the buttons of the start screen: a protocol file can also be dragged onto the page to open it. The file extension .netcanvas is not translated.',
  },
  fromScratchOrATemplate: {
    id: 'architect.home.cover.fromScratchOrATemplate',
    defaultMessage: 'From scratch or from a template',
    description:
      'Second line on the button “Create a new protocol” of the start screen.',
  },
  fromThisDeviceOrAFile: {
    id: 'architect.home.cover.fromThisDeviceOrAFile',
    defaultMessage: 'From this device or from a file',
    description:
      'Second line on the button “Open an existing protocol” of the start screen. Saved protocols are kept on the device; a file is a protocol file (.netcanvas).',
  },
  openTheSampleProtocol: {
    id: 'architect.home.cover.openTheSampleProtocol',
    defaultMessage: 'Open the Sample Protocol',
    description:
      'Button on the start screen that opens the Sample Protocol, a complete example.',
  },
  aCompleteExample: {
    id: 'architect.home.cover.aCompleteExample',
    defaultMessage: 'A complete example to explore',
    description:
      'Second line on the button “Open the Sample Protocol” of the start screen.',
  },
});

type CoverProps = {
  onCreate: () => void;
  onOpenExisting: () => void;
  onOpenSample: () => void;
};

/** The first page of the start screen: a picture, and the ways into a protocol. */
const Cover = ({ onCreate, onOpenExisting, onOpenSample }: CoverProps) => {
  const intl = useAppIntl();
  const scene = useRef<HTMLDivElement>(null);
  const { style, onPointerMove, onPointerLeave } = useCardParallax(
    scene,
    scene,
  );
  const { group, rise } = useStartScreenMotion();

  return (
    <motion.div
      ref={scene}
      style={style}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className="paper-scene absolute inset-0"
    >
      <div aria-hidden className="paper-squares absolute inset-0" />
      <div
        aria-hidden
        data-direction-exempt
        data-mirrors
        className="paper-art pointer-events-none absolute inset-0"
      >
        <Compasses />
      </div>

      <motion.div
        variants={group()}
        initial="hidden"
        animate="visible"
        className="pointer-events-none absolute inset-0 flex flex-col justify-center pt-27 pb-20 [@container_(orientation:portrait)]:justify-start [@container_(orientation:portrait)]:pt-36"
      >
        <div className={MEASURE}>
          <div
            className={cx(
              'flex w-[min(47cqw,54rem)] flex-col gap-[clamp(1.25rem,3.8cqh,2.75rem)]',
              '[@container_(orientation:portrait)]:w-auto',
            )}
          >
            <motion.div variants={rise()}>
              <Heading
                level="h1"
                margin="none"
                className="text-[clamp(2.5rem,min(5.4cqw,10cqh),6.25rem)] leading-[0.95] font-black tracking-[-0.03em] text-balance [@container_(orientation:portrait)]:text-[8.4cqw]"
                {...routeFocusTargetProps}
              >
                {intl.formatMessage(messages.designYourNetworkInterview)}
              </Heading>
            </motion.div>
            <motion.div
              variants={rise()}
              className="pointer-events-auto grid grid-cols-3 gap-[clamp(0.6rem,1cqw,1.1rem)]"
            >
              <ChoiceTile
                main
                icon={<FilePlus />}
                label={intl.formatMessage(messages.createANewProtocol)}
                description={intl.formatMessage(
                  messages.fromScratchOrATemplate,
                )}
                onClick={onCreate}
              />
              <ChoiceTile
                icon={<FolderOpen />}
                label={intl.formatMessage(messages.openAnExistingProtocol)}
                description={intl.formatMessage(messages.fromThisDeviceOrAFile)}
                onClick={onOpenExisting}
              />
              <ChoiceTile
                icon={<Shapes />}
                label={intl.formatMessage(messages.openTheSampleProtocol)}
                description={intl.formatMessage(messages.aCompleteExample)}
                onClick={onOpenSample}
              />
            </motion.div>
            <motion.div variants={rise()}>
              <Paragraph intent="smallText" emphasis="muted" margin="none">
                {intl.formatMessage(messages.youCanAlsoDropAFile)}
              </Paragraph>
            </motion.div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};

export default Cover;
