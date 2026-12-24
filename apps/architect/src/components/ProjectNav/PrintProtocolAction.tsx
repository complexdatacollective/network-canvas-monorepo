import { Printer } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import {
  defineToolbarChild,
  ToolbarButton,
  type ToolbarButtonProps,
} from '@codaco/fresco-ui/SegmentedToolbar';
const messages = defineMessages({
  print: {
    id: 'architect.projectNav.printProtocolAction.print',
    defaultMessage: 'Print',
    description:
      'Label of the toolbar button on the Summary page that prints the protocol summary or saves it as a PDF. Print is a verb.',
  },
});

type PrintProtocolActionProps = {
  ref?: ToolbarButtonProps['ref'];
  onPrint: () => void;
};

export const PrintProtocolAction = defineToolbarChild(
  function PrintProtocolAction({ ref, onPrint }: PrintProtocolActionProps) {
    const intl = useAppIntl();

    return (
      <ToolbarButton
        ref={ref}
        icon={<Printer />}
        variant="default"
        color="primary"
        collapsible
        onClick={onPrint}
      >
        {intl.formatMessage(messages.print)}
      </ToolbarButton>
    );
  },
);
