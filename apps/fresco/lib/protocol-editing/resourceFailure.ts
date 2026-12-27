import {
  createMessageError,
  defineMessages,
} from '@codaco/app-i18n/message-errors';
import type { ResourceGatewayFailureSchema } from '@codaco/protocol-builder-core/contract/schemas';
import { resourceFailureMessages } from '@codaco/protocol-builder/resources/resourceMessages';

const messages = defineMessages({
  emptyFile: {
    id: 'fresco.protocolEditing.resourceFailure.emptyFile',
    defaultMessage: 'That file is empty. Choose a different file.',
    description:
      'Refusal shown when a researcher adds a file without any contents to the resources of a protocol.',
  },
  notFound: {
    id: 'fresco.protocolEditing.resourceFailure.notFound',
    defaultMessage: 'That resource is no longer available. Add it again.',
    description:
      'Refusal shown when a resource (an image, a roster, an API key) that a researcher added while editing a protocol was discarded or deleted before the change was saved.',
  },
  readOnly: {
    id: 'fresco.protocolEditing.resourceFailure.readOnly',
    defaultMessage: 'You can add resources only while you are editing.',
    description:
      'Refusal shown when a researcher adds a resource to a protocol that somebody else, or another browser tab, is editing.',
  },
  unreadableLayer: {
    id: 'fresco.protocolEditing.resourceFailure.unreadableLayer',
    defaultMessage: 'That file cannot be read as a GeoJSON file.',
    description:
      'Shown when the file of a map layer that a researcher chose is not valid GeoJSON. "GeoJSON" is the name of the file format.',
  },
  noPreview: {
    id: 'fresco.protocolEditing.resourceFailure.noPreview',
    defaultMessage: 'An API key has no preview.',
    description:
      'Shown in place of a preview when the chosen resource is an API key.',
  },
  bytesInRequest: {
    id: 'fresco.protocolEditing.resourceFailure.bytesInRequest',
    defaultMessage: 'The file was not uploaded. Add it again.',
    description:
      'Refusal shown when the contents of a file reached the server without being uploaded to file storage first.',
  },
});

const FAILURES = {
  bytesInRequest: ['invalid-request', messages.bytesInRequest],
  emptyFile: ['invalid-content', messages.emptyFile],
  noPreview: ['unsupported-kind', messages.noPreview],
  notFound: ['not-found', messages.notFound],
  readOnly: ['read-only', messages.readOnly],
  unreachable: ['unavailable', resourceFailureMessages.unreachable],
  unreadableLayer: ['invalid-content', messages.unreadableLayer],
  unreadableRoster: [
    'invalid-content',
    resourceFailureMessages.rosterUnreadable,
  ],
} as const;

/** Why nothing was done, in words that the browser translates. */
export function resourceFailure(
  problem: keyof typeof FAILURES,
  resourceId?: string,
): typeof ResourceGatewayFailureSchema.Type {
  const [reason, message] = FAILURES[problem];
  return {
    reason,
    message: createMessageError(message),
    retryable: reason === 'unavailable',
    ...(resourceId === undefined ? {} : { resourceId }),
  };
}

/** The same as the answer of a procedure for resources. */
export const failed = (...problem: Parameters<typeof resourceFailure>) => ({
  status: 'failed' as const,
  failure: resourceFailure(...problem),
});
