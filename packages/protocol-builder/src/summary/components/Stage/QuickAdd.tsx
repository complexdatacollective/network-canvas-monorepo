import { useContext } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { variableTypeLabel } from '../../../codebook/variableTypeLabels.ts';
import MiniTable from '../MiniTable.tsx';
import SummaryContext from '../SummaryContext.tsx';
import Variable from '../Variable.tsx';
import SectionFrame from './SectionFrame.tsx';
const chromeMessages = defineMessages({
  unknown: {
    id: 'protocolBuilder.chrome.protocolSummary.stage.quickAdd.unknown',
    defaultMessage: 'Unknown',
    description:
      "Value of the type row in the quick add table of the printable protocol summary when the variable's data type cannot be found.",
  },
});
const messages = defineMessages({
  quickAdd: {
    id: 'protocolBuilder.protocolSummary.stage.quickAdd.quickAdd',
    defaultMessage: 'Quick Add',
    description:
      "Section heading in the printable protocol summary, above the variable that a name generator's quick add field fills in with the typed name.",
  },
  attribute: {
    id: 'protocolBuilder.protocolSummary.stage.quickAdd.attribute',
    defaultMessage: 'Attribute',
    description:
      'Row label in the quick add table of the printable protocol summary; its value is the codebook variable the quick add field fills in.',
  },
  type: {
    id: 'protocolBuilder.protocolSummary.stage.quickAdd.type',
    defaultMessage: 'Type',
    description:
      'Row label in the quick add table of the printable protocol summary; its value is the data type of the variable (text, number and so on).',
  },
});

type QuickAddProps = {
  quickAdd?: string | null;
};

const QuickAdd = ({ quickAdd = null }: QuickAddProps) => {
  const intl = useAppIntl();
  const { index } = useContext(SummaryContext);

  if (!quickAdd) {
    return null;
  }

  const type = index.find(({ id }) => id === quickAdd)?.type;
  const typeLabel = variableTypeLabel(type);

  return (
    <SectionFrame title={intl.formatMessage(messages.quickAdd)}>
      <MiniTable
        rotated
        rows={[
          [
            <span key="label">{intl.formatMessage(messages.attribute)}</span>,
            <Variable key="var" id={quickAdd} />,
          ],
          [
            <span key="type-label">{intl.formatMessage(messages.type)}</span>,
            <span key="type-value">
              {typeLabel
                ? intl.formatMessage(typeLabel)
                : type || intl.formatMessage(chromeMessages.unknown)}
            </span>,
          ],
        ]}
      />
    </SectionFrame>
  );
};

export default QuickAdd;
