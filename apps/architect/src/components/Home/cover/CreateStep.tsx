import { motion } from 'motion/react';
import type { CSSProperties, ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { cx } from '~/utils/cva';

import { templateDetails } from '../templates/templateDetails';
import { useCardParallax } from '../templates/useCardParallax';
import { useStartScreenMotion } from '../useStartScreenMotion';
import BlankSheet from './BlankSheet';
import { MEASURE, type Page } from './StartPage';
import StepHeader from './StepHeader';
import { useFocusOnArrival } from './useFocusOnArrival';

const messages = defineMessages({
  howDoYouWantToStart: {
    id: 'architect.home.create.howDoYouWantToStart',
    defaultMessage: 'How do you want to start?',
    description:
      'Title of the page of the start screen on which the researcher chooses how to create a new protocol: from scratch or from a template.',
  },
  startFromScratch: {
    id: 'architect.home.create.startFromScratch',
    defaultMessage: 'Start from scratch',
    description:
      'Title of the large card that creates a new, empty protocol. The other card is “Use a template”.',
  },
  addYourOwnStages: {
    id: 'architect.home.create.addYourOwnStages',
    defaultMessage:
      'Begin with an empty protocol, and add each stage of the interview yourself.',
    description:
      'Description on the card “Start from scratch” of the start screen. A stage is one step of an interview.',
  },
  fromATemplate: {
    id: 'architect.home.create.useATemplate',
    defaultMessage: 'Use a template',
    description:
      'Title of the large card that opens the page with the protocol templates. The other card is “Start from scratch”.',
  },
  changeWhatYouNeed: {
    id: 'architect.home.create.changeWhatYouNeed',
    defaultMessage:
      'Begin with a protocol for a common kind of study, and change it to suit yours.',
    description:
      'Description on the card “Use a template” of the start screen.',
  },
});

type ChoiceProps = {
  title: string;
  description: string;
  onChoose: () => void;
  /** Whether the researcher has just come back from the page that it opens. */
  takesFocus?: boolean;
  className: string;
  children: ReactNode;
};

/** Half of the page: a large card that is one button. */
const Choice = ({
  title,
  description,
  onChoose,
  takesFocus = false,
  className,
  children,
}: ChoiceProps) => {
  const card = useFocusOnArrival<HTMLButtonElement>(takesFocus);
  const { style, onPointerMove, onPointerLeave, onFocusVisible } =
    useCardParallax(card, card);
  const { rise } = useStartScreenMotion();
  return (
    <motion.button
      ref={card}
      type="button"
      style={style}
      variants={rise()}
      onClick={onChoose}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onFocus={({ target }) => onFocusVisible(target.matches(':focus-visible'))}
      onBlur={() => onFocusVisible(false)}
      className={cx(
        'paper-scene focusable @container-size relative min-h-0 cursor-pointer overflow-hidden rounded-[28px] text-start',
        className,
      )}
    >
      <span
        aria-hidden
        data-direction-exempt
        data-mirrors
        // The drawing gives way to the text on a card that is too low for both.
        className="paper-art pointer-events-none absolute inset-0 block [@container_(height<13rem)]:hidden"
      >
        {children}
      </span>
      <span className="absolute inset-0 flex flex-col gap-3 p-[clamp(1.25rem,5cqw,2.5rem)]">
        <span className="font-heading text-[clamp(1.6rem,min(6.4cqw,9cqh),2.75rem)] leading-none font-extrabold tracking-tight wrap-anywhere hyphens-auto [hyphenate-limit-chars:10] rtl:leading-[1.4]">
          {title}
        </span>
        <span className="max-w-[24em] text-[clamp(0.95rem,2.6cqw,1.1rem)] leading-snug text-pretty wrap-anywhere">
          {description}
        </span>
      </span>
    </motion.button>
  );
};

/** Templates whose cards lie on the card “Use a template”, from below to above. */
const FANNED = [
  { id: 'transnational-networks', place: 'end-[-5%] bottom-[-3%] rotate-10' },
  { id: 'care-support-networks', place: 'end-[21%] bottom-[-1%] -rotate-2' },
  {
    id: 'mental-health-networks',
    place: 'end-[46%] bottom-[-9%] -rotate-14',
  },
];

const fannedStyle: CSSProperties & Record<`--${string}`, string> = {
  '--art-max': '96%',
  '--art-fit': '100%',
};

const TemplateFan = () =>
  FANNED.map(({ id, place }) => {
    const Artwork = templateDetails[id]?.Artwork;
    return (
      <span
        key={id}
        data-template={id}
        style={fannedStyle}
        className={cx(
          'paper-card absolute block aspect-6/5 h-[min(45cqh,38cqw)] bg-(--cut-ground) shadow-[6px_10px_0_color-mix(in_oklab,var(--paper-shade)_24%,transparent)]',
          place,
        )}
      >
        <span className="absolute inset-0 block overflow-hidden rounded-[inherit]">
          <span className="paper-art absolute inset-0 block">
            {Artwork && <Artwork />}
          </span>
        </span>
      </span>
    );
  });

type CreateStepProps = {
  /** The page that the researcher has just come back from. */
  cameBackFrom: Page | null;
  onBack: () => void;
  onScratch: () => void;
  onTemplate: () => void;
};

/** The two ways to create a protocol, side by side like an open magazine. */
const CreateStep = ({
  cameBackFrom,
  onBack,
  onScratch,
  onTemplate,
}: CreateStepProps) => {
  const intl = useAppIntl();
  const { group } = useStartScreenMotion();
  const fromTemplates = cameBackFrom === 'templates';
  return (
    <div
      className={cx(
        MEASURE,
        'tablet-landscape:min-h-116 flex h-full min-h-160 flex-col gap-[2.6cqh] pt-30 pb-24',
      )}
    >
      <StepHeader
        title={intl.formatMessage(messages.howDoYouWantToStart)}
        onBack={onBack}
        takesFocus={!fromTemplates}
      />
      <motion.div
        variants={group(0.2)}
        initial="hidden"
        animate="visible"
        className="tablet-landscape:grid-cols-2 tablet-landscape:grid-rows-1 grid min-h-0 flex-1 grid-rows-2 gap-5"
      >
        <Choice
          title={intl.formatMessage(messages.startFromScratch)}
          description={intl.formatMessage(messages.addYourOwnStages)}
          onChoose={onScratch}
          className="text-cyber-grape bg-[color-mix(in_oklab,var(--cut-a)_20%,var(--cut-table))] [--art-height:min(82cqh,80cqw)] [--cut-d:color-mix(in_oklab,var(--cut-b)_30%,white)] [--cut-deep:color-mix(in_oklab,var(--cut-slate)_45%,var(--cut-table))] [--shadow-strength:0.26]"
        >
          <BlankSheet />
        </Choice>
        <Choice
          title={intl.formatMessage(messages.fromATemplate)}
          description={intl.formatMessage(messages.changeWhatYouNeed)}
          onChoose={onTemplate}
          takesFocus={fromTemplates}
          className="text-cyber-grape bg-[color-mix(in_oklab,var(--cut-slate)_20%,var(--cut-table))]"
        >
          <TemplateFan />
        </Choice>
      </motion.div>
    </div>
  );
};

export default CreateStep;
