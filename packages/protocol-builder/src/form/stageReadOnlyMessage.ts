import { Redacted } from 'effect';

import type { MessageDescriptor } from '@codaco/app-i18n/messages';
import type {
  Presence,
  ReadOnlyReason,
} from '@codaco/protocol-builder-core/contract/schemas';

import { readOnlyMessage } from '../host/readOnlyMessage.ts';

type StageReadOnlyMessages = Readonly<
  Record<
    | Exclude<ReadOnlyReason['kind'], 'person'>
    | 'leaseLostTo'
    | 'heldBy'
    | 'heldByNobodyNamed'
    | 'protocolHeldBy'
    | 'protocolOwnOtherTab',
    MessageDescriptor
  >
>;

/** Why a stage is read-only, as the stage edit says it. */
type StageReadOnly = Readonly<{
  /** Absent when the host did not give one. */
  reason: ReadOnlyReason | undefined;
  holder: Presence | undefined;
  isProtocolReadOnly: boolean;
}>;

/** The message among `messages` for why a stage is read-only, and its values. */
export function stageReadOnlyMessage(
  messages: StageReadOnlyMessages,
  { reason, holder, isProtocolReadOnly }: StageReadOnly,
): ReturnType<typeof readOnlyMessage> {
  if (reason === undefined) {
    return holder === undefined
      ? { message: messages.heldByNobodyNamed }
      : {
          message: messages.heldBy,
          values: { holder: Redacted.value(holder.displayName) },
        };
  }
  return readOnlyMessage(
    {
      ...messages,
      person: messages.protocolHeldBy,
      ownOtherTab: isProtocolReadOnly
        ? messages.protocolOwnOtherTab
        : messages.ownOtherTab,
    },
    reason,
  );
}
