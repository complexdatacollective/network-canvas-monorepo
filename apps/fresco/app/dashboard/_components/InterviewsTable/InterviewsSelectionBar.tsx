'use client';

import { FileUp, Trash } from 'lucide-react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';

import SelectionBar from '../SelectionBar';

const messages = defineMessages({
  selected: {
    id: 'fresco.InterviewsTable.InterviewsSelectionBar.selected',
    defaultMessage: '{value1, plural, one {# selected} other {# selected}}',
    description:
      'Count of selected rows, shown in the floating bar at the bottom of the Interviews table once rows are selected. value1 is the number of selected interviews.',
  },
  selectAll: {
    id: 'fresco.InterviewsTable.InterviewsSelectionBar.selectAll',
    defaultMessage: 'Select all {value1, number}',
    description:
      'Text button in the floating selection bar of the Interviews table, shown when only some rows are selected; selects every interview matching the current filters. value1 is the total number of interviews.',
  },
  deleteSelected: {
    id: 'fresco.InterviewsTable.InterviewsSelectionBar.deleteSelected',
    defaultMessage: 'Delete Selected',
    description:
      'Button in the floating selection bar of the Interviews table; starts deleting the selected interviews (trash icon, destructive colour).',
  },
  exportSelected: {
    id: 'fresco.InterviewsTable.InterviewsSelectionBar.exportSelected',
    defaultMessage: 'Export Selected',
    description:
      'Button in the floating selection bar of the Interviews table; starts exporting the interview data of the selected interviews (verb, not a noun).',
  },
  deselectAll: {
    id: 'fresco.InterviewsTable.InterviewsSelectionBar.deselectAll',
    defaultMessage: 'Deselect all',
    description:
      'Accessible name of the close (X) button in the selection bar of the Interviews table; clears the selection. Read only by screen readers.',
  },
});

type InterviewsSelectionBarProps = {
  selectedCount: number;
  totalCount: number;
  isBusy: boolean;
  onSelectAllMatching: () => void;
  onDeselectAll: () => void;
  onDeleteSelected: () => void;
  onExportSelected: () => void;
};

export const InterviewsSelectionBar = ({
  selectedCount,
  totalCount,
  isBusy,
  onSelectAllMatching,
  onDeselectAll,
  onDeleteSelected,
  onExportSelected,
}: InterviewsSelectionBarProps) => {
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
