import { Redacted } from 'effect';

import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import type { ReadOnlyReason } from '@codaco/protocol-builder-core/contract/schemas';

type ReadOnlyMessages = Readonly<
  Record<ReadOnlyReason['kind'] | 'leaseLostTo', MessageDescriptor>
>;

/** The message for `reason` among those of a screen, and the values it takes. */
export function readOnlyMessage(
  messages: ReadOnlyMessages,
  reason: ReadOnlyReason,
): Readonly<{
  message: MessageDescriptor;
  values?: Record<string, string | number>;
}> {
  switch (reason.kind) {
    case 'person':
      return {
        message: messages.person,
        values: { holder: Redacted.value(reason.displayName) },
      };
    case 'leaseLost':
      return reason.displayName === undefined
        ? { message: messages.leaseLost }
        : {
            message: messages.leaseLostTo,
            values: { holder: Redacted.value(reason.displayName) },
          };
    case 'publishedVersion':
      return {
        message: messages.publishedVersion,
        values: { versionNumber: reason.versionNumber },
      };
    case 'olderSchema':
      return {
        message: messages.olderSchema,
        values: { schemaVersion: reason.schemaVersion },
      };
    case 'ownOtherTab':
    case 'unavailable':
      return { message: messages[reason.kind] };
    default: {
      const unhandled: never = reason;
      throw new Error('Unhandled read-only reason', { cause: unhandled });
    }
  }
}
