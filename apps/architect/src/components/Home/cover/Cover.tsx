import { FilePlus, FolderOpen, Shapes } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { useShouldSkipAnimations } from '@codaco/fresco-ui/hooks/useSafeAnimate';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import { routeFocusTargetProps } from '~/components/RouteFocus';
import { cx } from '~/utils/cva';

import type { ProtocolRowItem } from '../library/useProtocolRows';
import { useCardParallax } from '../templates/useCardParallax';
import { useStartScreenMotion } from '../useStartScreenMotion';
import ChoiceTile from './ChoiceTile';
import Compasses from './Compasses';
import TravelingPencil from './pencil/TravelingPencil';
import RecentTile from './RecentTile';
import { MEASURE } from './StartPage';
import type { Page } from './startPages';

const messages = defineMessages({
  designYourNetworkInterview: {
    id: 'architect.home.cover.designYourNetworkInterview',
    defaultMessage: 'Design your network interview',
    description:
      'Main heading of the start screen. A network interview is an interview about the people in a participant’s life and how they are connected.',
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
  /** Whether the pencil that draws on the page is paused. */
  isPaused: boolean;
  /** The page that the researcher has just come back from. */
  cameBackFrom: Page | null;
  /** The protocol that was edited last, if any is saved. */
  recent: ProtocolRowItem | undefined;
  onCreate: () => void;
  onOpenExisting: () => void;
  onOpenSample: () => void;
};

/** The first page of the start screen: a picture, and the ways into a protocol. */
const Cover = ({
  isPaused,
  cameBackFrom,
  recent,
  onCreate,
  onOpenExisting,
  onOpenSample,
}: CoverProps) => {
  const intl = useAppIntl();
  const scene = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLDivElement>(null);
  const isStill = useShouldSkipAnimations();
  const { style, onPointerMove, onPointerLeave } = useCardParallax(
    scene,
    scene,
    56,
  );
  const { group, slide, fade } = useStartScreenMotion();

  // The drawing follows the cursor over the whole window, also where it is over
  // the header or the toolbar, which lie in front of the page.
  const follow = useRef({ onPointerMove, onPointerLeave });
  useEffect(() => {
    follow.current = { onPointerMove, onPointerLeave };
  });
  useEffect(() => {
    const move = (event: PointerEvent) => {
      // It is at rest behind an open dialog.
      if (scene.current?.closest('[inert]')) follow.current.onPointerLeave();
      else follow.current.onPointerMove(event);
    };
    const leave = () => follow.current.onPointerLeave();
    window.addEventListener('pointermove', move);
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, []);

  return (
    <motion.div
      ref={scene}
      style={style}
      variants={group()}
      className="paper-scene absolute inset-0"
    >
      <motion.div
        aria-hidden
        // It arrives line by line.
        variants={fade}
        data-direction-exempt
        data-mirrors
        // The drawing continues beyond the page, which would scroll without this.
        className="paper-art pointer-events-none absolute inset-0 overflow-hidden"
      >
        <Compasses ref={picture} />
      </motion.div>
      <motion.div
        aria-hidden
        variants={fade}
        data-direction-exempt
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <TravelingPencil
          picture={picture}
          state={isStill ? 'still' : isPaused ? 'paused' : 'moving'}
        />
      </motion.div>

      <motion.div
        variants={group()}
        className="stacked-cover:justify-start stacked-cover:pt-36 absolute inset-0 flex scroll-pt-27 scroll-pb-20 flex-col justify-center-safe overflow-y-auto mask-[linear-gradient(to_bottom,transparent_4.5rem,black_6.5rem)] pt-27 pb-20"
      >
        <div className={MEASURE}>
          <div
            className={cx(
              'flex w-[min(47cqw,54rem)] flex-col gap-[clamp(0.75rem,2.9cqh,2.75rem)]',
              'stacked-cover:w-auto',
            )}
          >
            <motion.div variants={slide()}>
              <Heading
                level="h1"
                margin="none"
                // Arabic lines have to be further apart, so they are set smaller.
                className="stacked-cover:text-[8.4cqw] stacked-cover:rtl:text-[8.4cqw] text-[clamp(2.5rem,min(5.4cqw,10cqh),6.25rem)] leading-[0.95] font-black tracking-[-0.03em] text-balance rtl:text-[clamp(2.5rem,min(4.7cqw,8cqh),5.5rem)] rtl:leading-[1.4]"
                {...routeFocusTargetProps}
              >
                {intl.formatMessage(messages.designYourNetworkInterview)}
              </Heading>
            </motion.div>
            <motion.div
              variants={group()}
              className="grid grid-cols-3 gap-[clamp(0.6rem,1cqw,1.1rem)] @max-[22rem]:grid-cols-1"
            >
              <ChoiceTile
                main
                icon={<FilePlus />}
                label={intl.formatMessage(messages.createANewProtocol)}
                description={intl.formatMessage(
                  messages.fromScratchOrATemplate,
                )}
                takesFocus={cameBackFrom === 'create'}
                onClick={onCreate}
              />
              <ChoiceTile
                icon={<FolderOpen />}
                label={intl.formatMessage(messages.openAnExistingProtocol)}
                description={intl.formatMessage(messages.fromThisDeviceOrAFile)}
                takesFocus={cameBackFrom === 'open'}
                onClick={onOpenExisting}
              />
              <ChoiceTile
                icon={<Shapes />}
                label={intl.formatMessage(messages.openTheSampleProtocol)}
                description={intl.formatMessage(messages.aCompleteExample)}
                onClick={onOpenSample}
              />
              {recent && <RecentTile protocol={recent} />}
            </motion.div>
            <motion.div
              variants={slide()}
              // With another row above it, a low window has no room for it.
              className={cx(recent && '[@container_(height<42rem)]:hidden')}
            >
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
