import { FilePlus, LayoutGrid } from 'lucide-react';
import { motion } from 'motion/react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { useStartScreenMotion } from '../useStartScreenMotion';
import BlankSheet from './BlankSheet';
import Choice from './Choice';
import type { Page } from './StartPage';
import Step from './Step';
import TemplateFan from './TemplateFan';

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
  chooseFromTemplates: {
    id: 'architect.home.create.chooseFromTemplates',
    defaultMessage:
      '{count, plural, one {Begin with a ready-made protocol for a common kind of study, and change it to suit yours.} other {Choose from # ready-made protocols for common kinds of study, and change one to suit yours.}}',
    description:
      'Description on the card “Use a template” of the start screen. count is the number of templates.',
  },
});

type CreateStepProps = {
  /** The page that the researcher has just come back from. */
  cameBackFrom: Page | null;
  templateCount: number;
  onBack: () => void;
  onScratch: () => void;
  onTemplate: () => void;
};

/** The two ways to create a protocol, side by side. */
const CreateStep = ({
  cameBackFrom,
  templateCount,
  onBack,
  onScratch,
  onTemplate,
}: CreateStepProps) => {
  const intl = useAppIntl();
  const { group } = useStartScreenMotion();
  const fromTemplates = cameBackFrom === 'templates';
  return (
    <Step
      title={intl.formatMessage(messages.howDoYouWantToStart)}
      onBack={onBack}
      takesFocus={!fromTemplates}
      className="tablet-landscape:min-h-116 h-full min-h-160 gap-[clamp(1.25rem,4cqh,2.5rem)]"
    >
      <motion.div
        variants={group()}
        className="tablet-landscape:grid-cols-[5fr_7fr] tablet-landscape:grid-rows-1 grid min-h-0 flex-1 grid-rows-2 gap-5 text-[clamp(1rem,1.2cqw,1.25rem)]"
      >
        <Choice
          icon={<FilePlus />}
          title={intl.formatMessage(messages.startFromScratch)}
          description={intl.formatMessage(messages.addYourOwnStages)}
          onChoose={onScratch}
          className="bg-[color-mix(in_oklab,var(--cut-a)_20%,var(--cut-table))] [--art-height:min(80cqh,84cqw)] [--cut-d:color-mix(in_oklab,var(--cut-b)_30%,white)] [--cut-deep:color-mix(in_oklab,var(--cut-slate)_45%,var(--cut-table))] [--shadow-strength:0.26]"
        >
          <BlankSheet />
        </Choice>
        <Choice
          icon={<LayoutGrid />}
          title={intl.formatMessage(messages.fromATemplate)}
          description={intl.formatMessage(messages.chooseFromTemplates, {
            count: templateCount,
          })}
          onChoose={onTemplate}
          takesFocus={fromTemplates}
          className="bg-[color-mix(in_oklab,var(--cut-slate)_20%,var(--cut-table))]"
        >
          <TemplateFan />
        </Choice>
      </motion.div>
    </Step>
  );
};

export default CreateStep;
