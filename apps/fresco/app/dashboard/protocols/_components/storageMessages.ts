import { defineMessages } from '@codaco/app-i18n/messages';

export const storageMessages = defineMessages({
  noStorage: {
    id: 'fresco.protocolStorage.noStorage',
    defaultMessage: 'This protocol contains files. Set up file storage first.',
    description:
      'Reason why a protocol that contains images or other files cannot be created or imported yet. File storage is the service where Fresco stores these files.',
  },
});
