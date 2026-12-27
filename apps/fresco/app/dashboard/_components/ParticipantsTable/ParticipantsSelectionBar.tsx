'use client';

import { FileUp, Trash } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';

import SelectionBar from '../SelectionBar';

const messages = defineMessages({
  selected: {
    id: 'fresco.ParticipantsTable.ParticipantsSelectionBar.selected',
    defaultMessage: '{value1, plural, one {# selected} other {# selected}}',
    description:
      'Count shown in the floating bar that appears when rows of the Participants table are selected. value1 is the number of selected participants.',
  },
  selectAll: {
    id: 'fresco.ParticipantsTable.ParticipantsSelectionBar.selectAll',
    defaultMessage: 'Select all {value1, number}',
    description:
      'Text button in the floating selection bar of the Participants table that selects every participant matching the current filter, not only the visible page. value1 is the total number of matching participants.',
  },
  deleteSelected: {
    id: 'fresco.ParticipantsTable.ParticipantsSelectionBar.deleteSelected',
    defaultMessage: 'Delete Selected',
    description:
      'Button in the floating selection bar of the Participants table that deletes the selected participants, after a confirmation dialog.',
  },
  exportSelected: {
    id: 'fresco.ParticipantsTable.ParticipantsSelectionBar.exportSelected',
    defaultMessage: 'Export Selected',
    description:
      'Button in the floating selection bar of the Participants table that exports the selected participants, with their interview links, to a file.',
  },
  deselectAll: {
    id: 'fresco.ParticipantsTable.ParticipantsSelectionBar.deselectAll',
    defaultMessage: 'Deselect all',
    description:
      'Accessible name of the close button of the selection bar in the Participants table; read only by screen readers. Clears the selection.',
  },
});

type ParticipantsSelectionBarProps = {
  selectedCount: number;
  totalCount: number;
  isBusy: boolean;
  onSelectAllMatching: () => void;
  onDeselectAll: () => void;
  onDeleteSelected: () => void;
  onExportSelected: () => void;
};

export const ParticipantsSelectionBar = ({
  selectedCount,
  totalCount,
  isBusy,
  onSelectAllMatching,
  onDeselectAll,
  onDeleteSelected,
  onExportSelected,
}: ParticipantsSelectionBarProps) => {
  const intl = useAppIntl();

  return (
    <SelectionBar
      selectedCount={selectedCount}
      totalCount={totalCount}
      isBusy={isBusy}
      labels={{
        selected: intl.formatMessage(messages.selected, {
          value1: selectedCount,
        }),
        selectAll: intl.formatMessage(messages.selectAll, {
          value1: totalCount,
        }),
        deselectAll: intl.formatMessage(messages.deselectAll),
      }}
      onSelectAll={onSelectAllMatching}
      onDeselectAll={onDeselectAll}
    >
      <Button
        size="sm"
        onClick={onDeleteSelected}
        color="destructive"
        disabled={isBusy}
        icon={<Trash className="size-4" />}
      >
        {intl.formatMessage(messages.deleteSelected)}
      </Button>
      <Button
        size="sm"
        onClick={onExportSelected}
        disabled={isBusy}
        icon={<FileUp className="size-4" />}
      >
        {intl.formatMessage(messages.exportSelected)}
      </Button>
    </SelectionBar>
  );
};
