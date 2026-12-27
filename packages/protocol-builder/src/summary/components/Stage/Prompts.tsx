/* eslint-disable react/jsx-props-no-spreading */

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { LocalizedString } from '@codaco/protocol-validation';

import Prompt from './Prompt.tsx';
import SectionFrame from './SectionFrame.tsx';
const messages = defineMessages({
  prompts: {
    id: 'protocolBuilder.protocolSummary.stage.prompts.prompts',
    defaultMessage: 'Prompts',
    description:
      'Section heading in the printable protocol summary, above the list of prompts (the questions or instructions participants see) of a stage.',
  },
});

export type PromptType = {
  id?: string;
  text: LocalizedString;
  [key: string]: unknown;
};

type PromptsProps = {
  prompts?: PromptType[] | null;
  stageType: string;
};

const Prompts = ({ prompts = null, stageType }: PromptsProps) => {
  const intl = useAppIntl();
  if (!prompts) {
    return null;
  }

  return (
    <SectionFrame title={intl.formatMessage(messages.prompts)}>
      {prompts.map((prompt) => (
        <Prompt key={prompt.id} {...prompt} stageType={stageType} />
      ))}
    </SectionFrame>
  );
};

export default Prompts;
