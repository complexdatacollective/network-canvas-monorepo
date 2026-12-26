import { defineMessages, type IntlShape } from '@codaco/app-i18n/messages';
import {
  describeImportFailure as describeFailure,
  getImportFailureKind as getFileFailureKind,
  type ImportFailureDescription,
  type ImportFailureKind,
  openFailureText,
} from '@codaco/protocol-builder/protocolFile/importFailureText';

import { isStorageUnavailableError } from './storageErrors';

const messages = defineMessages({
  storage: {
    id: 'architect.importFailure.storage',
    defaultMessage:
      'Architect could not save this protocol on this device. Your device may be out of space, or your browser may be blocking storage \u2014 which is common in a private window.',
    description:
      'Error shown when a protocol being imported or opened cannot be stored in the browser because the device is out of space or storage is blocked, as in a private browsing window.',
  },
});

/** `null` means that Architect is at fault, and the failure is reported. */
export const getImportFailureKind = (
  error: unknown,
): ImportFailureKind | 'storageUnavailable' | null =>
  getFileFailureKind(error) ??
  (isStorageUnavailableError(error) ? 'storageUnavailable' : null);

/**
 * Describe why Architect could not open a protocol. A failure to store the
 * protocol is named separately, because the file is not at fault.
 */
export const describeImportFailure = (
  error: unknown,
  subject: 'protocol' | 'template',
  intl?: IntlShape,
): ImportFailureDescription =>
  describeFailure(
    error,
    isStorageUnavailableError(error)
      ? { message: messages.storage }
      : openFailureText(subject, 'Architect'),
    intl,
  );
