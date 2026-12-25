import { Trash2 } from 'lucide-react';
import { AnimatePresence } from 'motion/react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import CloseButton from '@codaco/fresco-ui/CloseButton';
import { MotionSurface } from '@codaco/fresco-ui/layout/Surface';
import { floatingBarPresence } from '@codaco/fresco-ui/motion';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

const messages = defineMessages({
  selected: {
    id: 'fresco.ProtocolsSelectionBar.selected',
    defaultMessage: '{count, plural, other {# selected}}',
    description:
      'Shown in the bar that appears when protocols are selected on the Protocols page. count is the number of selected protocols.',
  },
  selectAll: {
    id: 'fresco.ProtocolsSelectionBar.selectAll',
    defaultMessage: 'Select all {count, number}',
    description:
      'Button in the bar that appears when protocols are selected on the Protocols page. It selects every protocol that the search found. count is the number of these protocols.',
  },
  delete: {
    id: 'fresco.ProtocolsSelectionBar.delete',
    defaultMessage: 'Delete selected',
    description:
      'Button in the bar that appears when protocols are selected on the Protocols page. It opens the dialog that deletes the selected protocols.',
  },
  deselectAll: {
    id: 'fresco.ProtocolsSelectionBar.deselectAll',
    defaultMessage: 'Deselect all',
    description:
      'Accessible name of the button that closes the bar for the selected protocols on the Protocols page, so that no protocol is selected.',
  },
});

export default function ProtocolsSelectionBar({
  selectedCount,
  totalCount,
  onSelectAll,
  onDeselectAll,
  onDelete,
}: Readonly<{
  selectedCount: number;
  totalCount: number;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onDelete: (opener: HTMLElement) => void;
}>) {
  const intl = useAppIntl();
  return (
    <AnimatePresence>
      {selectedCount > 0 && (
        <MotionSurface
          floating
          noContainer
          spacing="sm"
          shadow="md"
          variants={floatingBarPresence}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-x-4 bottom-4 z-50 mx-auto flex w-fit flex-wrap items-center justify-center gap-4 rounded"
        >
          <Paragraph margin="none" role="status" className="shrink-0">
            {intl.formatMessage(messages.selected, { count: selectedCount })}
          </Paragraph>
          {selectedCount < totalCount && (
            <Button variant="text" onClick={onSelectAll}>
              {intl.formatMessage(messages.selectAll, { count: totalCount })}
            </Button>
          )}
          <Button
            color="destructive"
            icon={<Trash2 aria-hidden />}
            onClick={(event) => onDelete(event.currentTarget)}
          >
            {intl.formatMessage(messages.delete)}
          </Button>
          <CloseButton
            onClick={onDeselectAll}
            title={intl.formatMessage(messages.deselectAll)}
          />
        </MotionSurface>
      )}
    </AnimatePresence>
  );
}
