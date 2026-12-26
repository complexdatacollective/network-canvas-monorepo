'use client';

import { commonMessages } from '@codaco/app-i18n/common';
import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Button } from '@codaco/fresco-ui/Button';
import Dialog from '@codaco/fresco-ui/dialogs/Dialog';
import useSafeLocalStorage from '@codaco/fresco-ui/hooks/useSafeLocalStorage';
import { useExportProgress } from '~/components/ExportProgressProvider';
import {
  type FrescoExportOptions,
  FrescoExportOptionsSchema,
} from '~/schemas/export';

import ExportOptionsView from './ExportOptionsView';

const messages = defineMessages({
  confirmFileExportOptions: {
    id: 'fresco.interviews.ExportInterviewsDialog.confirmFileExportOptions',
    defaultMessage: 'Confirm File Export Options',
    description:
      'Title of the dialog, opened from the interviews table, where the researcher confirms the file options (CSV, GraphML, layout) before exporting interview data.',
  },
  beforeExportingPleaseConfirmTheExportOptions: {
    id: 'fresco.interviews.ExportInterviewsDialog.beforeExportingPleaseConfirmTheExportOptions',
    defaultMessage:
      'Before exporting, please confirm the export options that you wish to use. Fresco keeps your choices in this browser for the next export.',
    description:
      'Description under the title of the dialog for confirming interview data export options. Fresco is the name of the application.',
  },
  startExportProcess: {
    id: 'fresco.interviews.ExportInterviewsDialog.startExportProcess',
    defaultMessage: 'Start export process',
    description:
      'Confirm button in the footer of the dialog for interview data export options; pressing it starts exporting and downloading the selected interviews.',
  },
});

const DEFAULT_OPTIONS: FrescoExportOptions = {
  exportCSV: true,
  exportGraphML: true,
  includeProtocolFiles: false,
  excludeTestInterviews: true,
  globalOptions: {
    useScreenLayoutCoordinates: true,
    screenLayoutHeight: 1080,
    screenLayoutWidth: 1920,
  },
};

export const ExportInterviewsDialog = ({
  open,
  handleCancel,
  interviewIds,
  onStart,
}: {
  open: boolean;
  handleCancel: () => void;
  interviewIds: string[];
  /** `finished` settles after the export, whether or not it succeeded. */
  onStart?: (finished: Promise<void>) => void;
}) => {
  const intl = useAppIntl();

  const { startExport } = useExportProgress();

  const [savedOptions, setExportOptions] = useSafeLocalStorage(
    'exportOptions',
    FrescoExportOptionsSchema,
    DEFAULT_OPTIONS,
  );
  // Options that were saved before Fresco had all of these choices lack some.
  const exportOptions = { ...DEFAULT_OPTIONS, ...savedOptions };

  const handleConfirm = () => {
    const finished = startExport(interviewIds, exportOptions);
    onStart?.(finished);
    handleCancel();
  };

  return (
    <Dialog
      open={open}
      closeDialog={handleCancel}
      title={intl.formatMessage(messages.confirmFileExportOptions)}
      description={intl.formatMessage(
        messages.beforeExportingPleaseConfirmTheExportOptions,
      )}
      footer={
        <>
          <Button onClick={handleCancel}>
            {intl.formatMessage(commonMessages.cancel)}
          </Button>
          <Button onClick={handleConfirm} color="primary">
            {intl.formatMessage(messages.startExportProcess)}
          </Button>
        </>
      }
    >
      <ExportOptionsView
        exportOptions={exportOptions}
        setExportOptions={setExportOptions}
      />
    </Dialog>
  );
};
