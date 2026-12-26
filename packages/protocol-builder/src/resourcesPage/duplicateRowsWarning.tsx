import { createElement } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { AppMessage } from '@codaco/app-i18n/react';
import type { DialogContextType } from '@codaco/fresco-ui/dialogs/DialogProvider';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

const messages = defineMessages({
  warningContainsDuplicateRows: {
    id: 'protocolBuilder.form.autoFileDrop.warningContainsDuplicateRows',
    defaultMessage: 'Warning: {value1} contains duplicate rows',
    description:
      'Title of the warning dialog shown after the researcher adds a network data file (a roster of nodes) that has duplicate rows. value1 is the file name.',
  },
  theFileContainsDuplicateDuplicate: {
    id: 'protocolBuilder.form.autoFileDrop.theFileContainsDuplicateDuplicate',
    defaultMessage:
      'The file contains {count, plural, one {# duplicate row} other {# duplicate rows}}. Duplicate rows will be removed when this roster is used in Fresco.',
    description:
      'Queued warning after importing a network resource. count is the number of duplicate rows detected; Fresco removes these rows when using the roster, not during this import.',
  },
  considerRemovingDuplicatesFromYourCSV: {
    id: 'protocolBuilder.form.autoFileDrop.considerRemovingDuplicatesFromYourCSV',
    defaultMessage:
      'Consider removing duplicates from your CSV file before importing.',
    description:
      'Second paragraph of the duplicate-rows warning dialog, advising the researcher to remove duplicate rows from the CSV file before importing it.',
  },
  oK: {
    id: 'protocolBuilder.assetBrowser.duplicateRowsWarning.oK',
    defaultMessage: 'OK',
    description: 'Button that dismisses the duplicate-rows warning dialog.',
  },
});

/**
 * Warn that a roster carries duplicate rows, which Fresco drops when it runs
 * the interview.
 *
 * Shared by every path that brings a file into the protocol, because the
 * warning is about the file rather than about how it arrived. Supplying a
 * missing roster is the same import as adding a new one, and a researcher who
 * repaired one in Resources would otherwise ship an interview whose roster
 * silently loses records — the one case where they had no chance to see it,
 * since the resource they are repairing is the one already in use.
 */
export const warnAboutDuplicateRows = (
  openDialog: DialogContextType['openDialog'],
  {
    fileName,
    duplicateRows,
    finalFocus,
  }: {
    fileName: string;
    duplicateRows: number;
    finalFocus?: () => HTMLElement | null;
  },
): void => {
  if (duplicateRows <= 0) {
    return;
  }

  void openDialog({
    type: 'acknowledge',
    intent: 'warning',
    title: createElement(AppMessage, {
      message: messages.warningContainsDuplicateRows,
      values: { value1: fileName },
    }),
    children: (
      <>
        <Paragraph>
          {createElement(AppMessage, {
            message: messages.theFileContainsDuplicateDuplicate,
            values: { count: duplicateRows },
          })}
        </Paragraph>
        <Paragraph>
          {createElement(AppMessage, {
            message: messages.considerRemovingDuplicatesFromYourCSV,
          })}
        </Paragraph>
      </>
    ),
    actions: {
      primary: {
        label: createElement(AppMessage, { message: messages.oK }),
        value: true,
      },
    },
    ...(finalFocus ? { finalFocus } : {}),
  });
};
