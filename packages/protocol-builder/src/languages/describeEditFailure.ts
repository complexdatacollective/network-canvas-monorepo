import { Redacted } from 'effect';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';

import type { EditorAccess, EditOutcome } from '../host/editorHost.ts';

const messages = defineMessages({
  failed: {
    id: 'protocolBuilder.languages.editFailure.failed',
    defaultMessage: 'Nothing was saved, because something went wrong.',
    description:
      'Error shown when a change to the languages of a protocol could not be saved, and trying again would not help.',
  },
  failedForNow: {
    id: 'protocolBuilder.languages.editFailure.failedForNow',
    defaultMessage:
      'Nothing was saved, because something went wrong. Try again.',
    description:
      'Error shown when a change to the languages or translations of a protocol could not be saved, for example because the connection to the server was lost. The change can be tried again.',
  },
  refused: {
    id: 'protocolBuilder.languages.editFailure.refused',
    defaultMessage:
      'Nothing was saved, because the protocol has changed and no longer allows this change.',
    description:
      'Error shown when a change to the languages of a protocol is refused, because somebody changed the protocol after the change was started. For example, the language is no longer in the protocol.',
  },
  person: {
    id: 'protocolBuilder.languages.editFailure.person',
    defaultMessage:
      'Nothing was saved, because {holder} is editing this protocol.',
    description:
      'Error shown when a change to the languages or translations of a protocol is refused, because another person is editing the protocol. holder is the name of that person.',
  },
  ownOtherTab: {
    id: 'protocolBuilder.languages.editFailure.ownOtherTab',
    defaultMessage:
      'Nothing was saved, because you are editing this protocol in another tab.',
    description:
      'Error shown when a change to the languages or translations of a protocol is refused, because the same person is editing the protocol in another tab of the browser.',
  },
  leaseLost: {
    id: 'protocolBuilder.languages.editFailure.leaseLost',
    defaultMessage:
      'Nothing was saved, because you are no longer editing this protocol.',
    description:
      'Error shown when a change to the languages or translations of a protocol is refused, because another person or another tab has since started to edit the protocol.',
  },
  leaseLostTo: {
    id: 'protocolBuilder.languages.editFailure.leaseLostTo',
    defaultMessage:
      'Nothing was saved, because {holder} is now editing this protocol.',
    description:
      'Error shown when a change to the languages or translations of a protocol is refused, because another person has since started to edit the protocol. holder is the name of that person.',
  },
  publishedVersion: {
    id: 'protocolBuilder.languages.editFailure.publishedVersion',
    defaultMessage:
      'Nothing was saved, because published version {versionNumber, number} of the protocol cannot be changed.',
    description:
      'Error shown when a change to the languages or translations of a protocol is refused, because the protocol on the page is a version that was already published for interviews. versionNumber is the number of that version.',
  },
  olderSchema: {
    id: 'protocolBuilder.languages.editFailure.olderSchema',
    defaultMessage:
      'Nothing was saved, because this protocol uses version {schemaVersion, number} of the protocol format, which is too old to edit here.',
    description:
      'Error shown when a change to the languages or translations of a protocol is refused, because the protocol was made for an earlier version of the Network Canvas protocol format. schemaVersion is the number of that format version.',
  },
  unavailable: {
    id: 'protocolBuilder.languages.editFailure.unavailable',
    defaultMessage:
      'Nothing was saved, because this protocol cannot be edited at the moment.',
    description:
      'Error shown when a change to the languages or translations of a protocol is refused, because the application does not let anybody edit the protocol for now.',
  },
});

export const describeReadOnly = (reason: ReadOnlyReason): string => {
  switch (reason.kind) {
    case 'person':
      return createMessageError(messages.person, {
        holder: Redacted.value(reason.displayName),
      });
    case 'ownOtherTab':
      return createMessageError(messages.ownOtherTab);
    case 'leaseLost':
      return reason.displayName === undefined
        ? createMessageError(messages.leaseLost)
        : createMessageError(messages.leaseLostTo, {
            holder: Redacted.value(reason.displayName),
          });
    case 'publishedVersion':
      return createMessageError(messages.publishedVersion, {
        versionNumber: reason.versionNumber,
      });
    case 'olderSchema':
      return createMessageError(messages.olderSchema, {
        schemaVersion: reason.schemaVersion,
      });
    case 'unavailable':
      break;
  }
  return createMessageError(messages.unavailable);
};

/** Why an edit wrote nothing, encoded as an error message; null if it did. */
export const describeEditFailure = (outcome: EditOutcome): string | null => {
  switch (outcome.status) {
    case 'saved':
    case 'unchanged':
      return null;
    case 'failed':
      return createMessageError(
        outcome.retryable ? messages.failedForNow : messages.failed,
      );
    case 'readOnly':
      return describeReadOnly(outcome.reason);
    case 'refused':
      break;
  }
  return createMessageError(messages.refused);
};

/** Why an open editor may not save now, encoded as an error message. */
export const saveRefusal = (access: EditorAccess): string | null => {
  switch (access.state) {
    case 'editing':
      return null;
    case 'readOnly':
      return access.saveRefusal ?? describeReadOnly(access.reason);
    case 'pending':
      break;
  }
  return createMessageError(messages.unavailable);
};
