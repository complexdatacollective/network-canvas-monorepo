import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { LocalizedString } from '@codaco/protocol-validation';

import { summaryMessages } from '../../summaryMessages.ts';
import MiniTable from '../MiniTable.tsx';
import { SummaryText } from '../SummaryText.tsx';
import SectionFrame from './SectionFrame.tsx';
const messages = defineMessages({
  rosterPanel: {
    id: 'protocolBuilder.protocolSummary.stage.rosterPanel.rosterPanel',
    defaultMessage: 'Roster panel',
    description:
      'Section heading in the printable protocol summary, above the title of the panel listing the people a roster name generator offers.',
  },
});

type RosterPanelProps = {
  panelTitle?: LocalizedString | null;
};

/** The heading a roster name generator shows over the people it offers. */
const RosterPanel = ({ panelTitle = null }: RosterPanelProps) => {
  const intl = useAppIntl();
  if (!panelTitle) {
    return null;
  }
  return (
    <SectionFrame title={intl.formatMessage(messages.rosterPanel)}>
      <MiniTable
        rotated
        rows={[
          [
            intl.formatMessage(summaryMessages.title),
            <SummaryText key="title" value={panelTitle} />,
          ],
        ]}
      />
    </SectionFrame>
  );
};

export default RosterPanel;
