import { useContext } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Heading from '@codaco/fresco-ui/typography/Heading';
import type { LocalizedString } from '@codaco/protocol-validation';

import { summaryMessages } from '../../summaryMessages.ts';
import { ControlName, getVariableMeta } from '../helpers.tsx';
import MiniTable from '../MiniTable.tsx';
import SummaryContext from '../SummaryContext.tsx';
import { SummaryMarkdown } from '../SummaryText.tsx';
import Variable from '../Variable.tsx';
const messages = defineMessages({
  nameGenerationStepInstructions: {
    id: 'protocolBuilder.protocolSummary.stage.nameGenerationStep.nameGenerationStepInstructions',
    defaultMessage: 'Name Generation Step Instructions',
    description:
      'Sub-heading in the printable protocol summary of a Family Pedigree stage in an old protocol, above the instructions shown to participants for its name generation step.',
  },
  formFields: {
    id: 'protocolBuilder.protocolSummary.stage.nameGenerationStep.formFields',
    defaultMessage: 'Form Fields',
    description:
      'Sub-heading in the printable protocol summary of a Family Pedigree stage in an old protocol, above the table of form fields in its name generation step.',
  },
});

type FormFieldType = {
  prompt: LocalizedString;
  variable: string;
};
type NameGenerationStepProps = {
  nameGenerationStep?: {
    text: LocalizedString;
    form: {
      fields?: FormFieldType[];
    };
  } | null;
};
const NameGenerationStep = ({
  nameGenerationStep = null,
}: NameGenerationStepProps) => {
  const intl = useAppIntl();
  const { index } = useContext(SummaryContext);
  if (!nameGenerationStep) {
    return null;
  }
  const fieldRows =
    nameGenerationStep.form?.fields?.map(({ prompt, variable }) => {
      const meta = getVariableMeta(index, variable);
      return [
        <Variable key={`var-${variable}`} id={variable} />,
        <ControlName key={`comp-${variable}`} component={meta.component} />,
        <SummaryMarkdown key={`prompt-${variable}`} value={prompt} />,
      ];
    }) ?? [];
  return (
    <>
      <Heading level="h3" className="text-lg">
        {intl.formatMessage(messages.nameGenerationStepInstructions)}
      </Heading>
      <SummaryMarkdown value={nameGenerationStep.text} />
      {fieldRows.length > 0 && (
        <>
          <Heading level="h3" className="text-lg">
            {intl.formatMessage(messages.formFields)}
          </Heading>
          <MiniTable
            wide
            rows={[
              [
                intl.formatMessage(summaryMessages.attribute),
                intl.formatMessage(summaryMessages.component),
                intl.formatMessage(summaryMessages.prompt),
              ],
              ...fieldRows,
            ]}
          />
        </>
      )}
    </>
  );
};
export default NameGenerationStep;
