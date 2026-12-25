import { Redacted } from 'effect';

import { createMessageError, defineMessages } from '@codaco/app-i18n/messages';
import type {
  Presence,
  ReadOnlyReason,
} from '@codaco/protocol-builder-core/contract/schemas';

/**
 * What an edit that reached nothing because editing had been taken away is
 * called on screen.
 *
 * One sentence for each reason, in a module of its own because more than one
 * thing says it: the shell, which reports it for a save and for a structural
 * write it declines, the controls that decide for themselves whether a write
 * may still happen (`writeRefusal` of the stage editor's form), and the
 * codebook changes that the stage keeps (`writeRefusal` of its codebook
 * store). `extractMessages` throws on a duplicated id, so a shared sentence
 * has exactly one declaration; it keeps the `shell.` area it was written for,
 * because that is where the researcher reads it.
 *
 * Encoded rather than formatted, because it is not rendered where it is
 * decided: it is handed to the form as a `formError`, held there until
 * something replaces it, and rendered by `FormErrors`, which decodes it — so a
 * refusal already on screen follows a change of language.
 */
const messages = defineMessages({
  readOnly: {
    id: 'protocolBuilder.shell.readOnlyRefusal',
    defaultMessage:
      'This stage is read-only, so your change was not made. Somebody else is editing it.',
    description:
      'Shown above a stage editor’s fields when the researcher cannot edit this stage — somebody else has it — and something they did would have written to it. A stage is one step of an interview.',
  },
  heldBy: {
    id: 'protocolBuilder.shell.readOnlyRefusalHeldBy',
    defaultMessage:
      'This stage is read-only, so your change was not made. {holder} is editing it.',
    description:
      'Shown above a stage editor’s fields when something the researcher did would have changed a stage that they cannot edit, because a named collaborator is editing it. holder is that person’s display name, which the host supplies. A stage is one step of an interview.',
  },
  ownOtherTab: {
    id: 'protocolBuilder.shell.readOnlyRefusalOwnOtherTab',
    defaultMessage:
      'This stage is read-only, so your change was not made. Another tab is editing it.',
    description:
      'Shown above a stage editor’s fields when something the researcher did would have changed a stage that they cannot edit, because the same researcher is already editing in another tab of the browser. A stage is one step of an interview.',
  },
  protocolHeldBy: {
    id: 'protocolBuilder.shell.readOnlyRefusalProtocolHeldBy',
    defaultMessage:
      'This stage is read-only, so your change was not made. {holder} is editing this protocol.',
    description:
      'Shown above a stage editor’s fields when something the researcher did would have changed a stage that they cannot edit, because another person is editing the protocol, who may have another stage open. holder is that person’s display name. A stage is one step of an interview.',
  },
  protocolOwnOtherTab: {
    id: 'protocolBuilder.shell.readOnlyRefusalProtocolOwnOtherTab',
    defaultMessage:
      'This stage is read-only, so your change was not made. You are editing this protocol in another tab.',
    description:
      'Shown above a stage editor’s fields when something the researcher did would have changed a stage that they cannot edit, because the same researcher is editing the protocol in another tab of the browser, which may show another stage. A stage is one step of an interview.',
  },
  leaseLost: {
    id: 'protocolBuilder.shell.readOnlyRefusalLeaseLost',
    defaultMessage:
      'This stage is read-only, so your change was not made. You are no longer editing this protocol.',
    description:
      'Shown above a stage editor’s fields when something the researcher did would have changed a stage that they cannot edit, because another person or another tab has since been allowed to edit the protocol. A stage is one step of an interview.',
  },
  leaseLostTo: {
    id: 'protocolBuilder.shell.readOnlyRefusalLeaseLostTo',
    defaultMessage:
      'This stage is read-only, so your change was not made. {holder} is now editing this protocol.',
    description:
      'Shown above a stage editor’s fields when something the researcher did would have changed a stage that they cannot edit, because another person has since taken over the editing of the protocol. holder is that person’s display name. A stage is one step of an interview.',
  },
  publishedVersion: {
    id: 'protocolBuilder.shell.readOnlyRefusalPublishedVersion',
    defaultMessage:
      'This stage is read-only, so your change was not made. It belongs to published version {versionNumber, number} of the protocol.',
    description:
      'Shown above a stage editor’s fields when something the researcher did would have changed a stage that they cannot edit, because it is part of a version of the protocol that was already published for interviews. “It” is the stage. versionNumber is the number of that version. A stage is one step of an interview.',
  },
  olderSchema: {
    id: 'protocolBuilder.shell.readOnlyRefusalOlderSchema',
    defaultMessage:
      'This stage is read-only, so your change was not made. This protocol uses version {schemaVersion, number} of the protocol format, which is too old to edit here.',
    description:
      'Shown above a stage editor’s fields when something the researcher did would have changed a stage that they cannot edit, because the protocol was made for an earlier version of the Network Canvas protocol format. schemaVersion is the number of that format version. A stage is one step of an interview.',
  },
  unavailable: {
    id: 'protocolBuilder.shell.readOnlyRefusalUnavailable',
    defaultMessage:
      'This stage is read-only, so your change was not made. This protocol cannot be edited at the moment.',
    description:
      'Shown above a stage editor’s fields when something the researcher did would have changed a stage that they cannot edit, because the application cannot let them edit the protocol for now, and no person is the cause. A stage is one step of an interview.',
  },
});

/**
 * Why a change to a stage that is open to be read but not changed was not
 * made. `reason` is absent when the host did not give one, and
 * `isProtocolReadOnly` is that of the stage edit.
 */
export function readOnlyRefusal(
  reason: ReadOnlyReason | undefined,
  holder: Presence | undefined,
  isProtocolReadOnly = false,
): string {
  if (reason === undefined) {
    return holder === undefined
      ? createMessageError(messages.readOnly)
      : createMessageError(messages.heldBy, {
          holder: Redacted.value(holder.displayName),
        });
  }
  switch (reason.kind) {
    case 'person':
      return createMessageError(messages.protocolHeldBy, {
        holder: Redacted.value(reason.displayName),
      });
    case 'ownOtherTab':
      return createMessageError(
        isProtocolReadOnly
          ? messages.protocolOwnOtherTab
          : messages.ownOtherTab,
      );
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
}
