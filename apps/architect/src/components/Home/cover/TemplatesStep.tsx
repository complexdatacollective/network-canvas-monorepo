import { motion } from 'motion/react';
import { useState } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { BundledTemplate } from '~/templates';
import { cx } from '~/utils/cva';

import type { TemplateFeature } from '../templates/templateFeatures';
import TemplateFilter from '../templates/TemplateFilter';
import TemplateWall from '../templates/TemplateWall';
import { useStartScreenMotion } from '../useStartScreenMotion';
import { MEASURE } from './StartPage';
import StepHeader from './StepHeader';

const messages = defineMessages({
  chooseATemplate: {
    id: 'architect.home.templatesStep.chooseATemplate',
    defaultMessage: 'Choose a template',
    description:
      'Title of the page of the start screen that shows the protocol templates that a researcher can start from.',
  },
});

type TemplatesStepProps = {
  templates: BundledTemplate[];
  onBack: () => void;
  onUseTemplate: (template: BundledTemplate) => void;
};

/** The wall of templates, on a page of its own. */
const TemplatesStep = ({
  templates,
  onBack,
  onUseTemplate,
}: TemplatesStepProps) => {
  const intl = useAppIntl();
  const { group } = useStartScreenMotion();
  const [feature, setFeature] = useState<TemplateFeature | null>(null);
  return (
    <div
      className={cx(
        MEASURE,
        'tablet-landscape:min-h-116 flex h-full min-h-160 flex-col gap-[2.2cqh] pt-30 pb-25',
      )}
    >
      <StepHeader
        title={intl.formatMessage(messages.chooseATemplate)}
        onBack={onBack}
      >
        <TemplateFilter
          templates={templates}
          feature={feature}
          onFeatureChange={setFeature}
        />
      </StepHeader>
      <motion.div
        variants={group(0.2)}
        initial="hidden"
        animate="visible"
        // The padding leaves room for the shadow of an open card.
        className="max-laptop:-mx-4 max-laptop:overflow-y-auto max-laptop:px-4 max-laptop:pb-12 flex min-h-0 flex-1 flex-col"
      >
        <TemplateWall
          templates={templates}
          feature={feature}
          onUseTemplate={onUseTemplate}
        />
      </motion.div>
    </div>
  );
};

export default TemplatesStep;
