import { useCallback, useMemo } from 'react';

import { defineMessages, withoutIsolates } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';

import { useEditorProtocol } from '../host/EditorHostProvider.tsx';

const messages = defineMessages({
  filename: {
    id: 'protocolBuilder.summary.print.filename',
    defaultMessage: '{name} Protocol Summary (Created {date})',
    description:
      'File name suggested when the protocol summary is saved as a PDF. name is the protocol name; date is the current date and time with punctuation replaced by hyphens. The extension is added separately.',
  },
});

const dateWithSafeChars = (date: string) =>
  date.replace(/[^a-zA-Z\d\s]/gi, '-').toLowerCase();

// Strip characters that are invalid in filenames on common platforms, and the
// invisible isolates a right-to-left interface puts around the protocol's
// name, keeping the name otherwise readable (case and spacing preserved).
const fileNameWithSafeChars = (name: string) =>
  withoutIsolates(name)
    .replace(/[/\\:*?"<>|]/g, '-')
    .trim();

/**
 * Prints the page. The browser suggests the title of the document as the name
 * of a PDF, so the title is the file's name while the page is printed.
 */
export const usePrintProtocol = (): { print: () => void } => {
  const intl = useAppIntl();
  const name = useEditorProtocol((protocol) => protocol.name);

  const print = useCallback(() => {
    const date = dateWithSafeChars(
      intl.formatDate(new Date(), {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
      }),
    );
    const previousTitle = window.document.title;
    window.document.title = `${fileNameWithSafeChars(
      intl.formatMessage(messages.filename, { name, date }),
    )}.pdf`;
    try {
      window.print();
    } finally {
      window.document.title = previousTitle;
    }
  }, [intl, name]);

  return useMemo(() => ({ print }), [print]);
};
