import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';

const messages = defineMessages({
  unnamed: {
    id: 'protocolBuilder.stageName.unnamed',
    defaultMessage: 'Stage without a name',
    description:
      'Shown in place of the name of a stage that has no name: in lists and on the map of the stages of a protocol, in the list of changes between two versions, and in dialogs and messages about a stage.',
  },
});

/** The name to show for a stage. A finish stage can have an empty label. */
export const stageName = (label: string, intl: IntlShape): string =>
  label === '' ? intl.formatMessage(messages.unnamed) : label;
