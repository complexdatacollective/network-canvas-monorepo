import { defineMessages } from '@codaco/app-i18n/messages';

export const storageMessages = defineMessages({
  s3Label: {
    id: 'fresco.storage.s3Label',
    defaultMessage: 'S3 / S3-Compatible',
    description: 'Label for S3 and compatible object storage providers.',
  },
  storageProvider: {
    id: 'fresco.settings.StorageProviderSection.storageProvider',
    defaultMessage: 'Storage Provider',
    description:
      'Label of the first field in the Storage card of Settings; names the service (S3-compatible storage or UploadThing) that stores uploaded files.',
  },
});
