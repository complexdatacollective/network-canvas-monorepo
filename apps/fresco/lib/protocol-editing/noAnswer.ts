import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';

const messages = defineMessages({
  noAnswer: {
    id: 'fresco.protocolEditing.noAnswer',
    defaultMessage:
      'The server did not answer. Check your internet connection, then try again.',
    description:
      'Shown when something that a person did to the draft of a protocol failed because the server could not be reached or had a problem.',
  },
});

/** What to say when a request to the server got no usable answer. */
export const noAnswer = (intl: IntlShape) =>
  intl.formatMessage(messages.noAnswer);
