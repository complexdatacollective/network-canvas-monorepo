import { defineMessages } from '@codaco/app-i18n/messages';

/** Wording that several parts of the start screen's protocol library share. */
export const libraryMessages = defineMessages({
  oK: {
    id: 'architect.home.libraryPanel.oK',
    defaultMessage: 'OK',
    description:
      'Button that dismisses an information or error dialog on the start screen.',
  },
  yourProtocols: {
    id: 'architect.home.library.yourProtocols',
    defaultMessage: 'Your protocols',
    description:
      'Heading on the start screen above the protocols that the researcher edited most recently, and title of the dialog with all of their protocols.',
  },
});
