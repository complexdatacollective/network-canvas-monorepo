import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import { emptyCurrentStorage } from '~/lib/storage/unreferencedFiles';

const messages = defineMessages({
  filesRemainInCurrentStorage: {
    id: 'fresco.actions.storageProvider.filesRemainInCurrentStorage',
    defaultMessage:
      'The storage was not changed, because Fresco could not delete the files that an unfinished import left in the current storage. Check that the current storage is available, and then try again. If the current storage is no longer available, ask the person who manages your server to configure the new storage with environment variables.',
    description:
      'Error shown in the storage step of the setup wizard and in the Storage card of Settings when the researcher changes the file storage (S3 or UploadThing), and files of a protocol import that was not completed cannot be deleted from the storage that Fresco uses now. Environment variables are settings of the server on which Fresco runs, and they take precedence over the storage settings in Fresco.',
  },
});

/**
 * Call it before Fresco is set up to use another storage. Returns an error when
 * a file that nothing uses remains, and the storage must then not be changed.
 */
export async function leaveCurrentStorage(): Promise<string | null> {
  return (await emptyCurrentStorage())
    ? null
    : createMessageError(messages.filesRemainInCurrentStorage);
}
