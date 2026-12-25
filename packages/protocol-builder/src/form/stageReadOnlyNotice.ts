import { Redacted } from 'effect';

import { defineMessages } from '@codaco/app-i18n/messages';
import type { useAppIntl } from '@codaco/app-i18n/react';
import type {
  Presence,
  ReadOnlyReason,
} from '@codaco/protocol-builder-core/contract/schemas';

const messages = defineMessages({
  heldBy: {
    id: 'protocolBuilder.shell.heldBy',
    defaultMessage:
      '{holder} is editing this stage, so you can read it but not change it.',
    description:
      'Shown at the top of a stage editor opened while a collaborator holds it. holder is that person’s display name, which the host supplies. A stage is one step of an interview.',
  },
  protocolHeldBy: {
    id: 'protocolBuilder.shell.protocolHeldBy',
    defaultMessage:
      '{holder} is editing this protocol, so you can read this stage but not change it.',
    description:
      'Shown at the top of a stage editor when another person is editing the protocol, who may have another stage open. holder is that person’s display name. A stage is one step of an interview.',
  },
  heldByNobodyNamed: {
    id: 'protocolBuilder.shell.heldByNobodyNamed',
    defaultMessage:
      'Somebody else is editing this stage, so you can read it but not change it.',
    description:
      'Shown at the top of a stage editor opened while somebody the host would not name holds it. A stage is one step of an interview.',
  },
  ownOtherTab: {
    id: 'protocolBuilder.shell.ownOtherTab',
    defaultMessage:
      'Another tab is editing this stage, so you can read it but not change it.',
    description:
      'Shown at the top of a stage editor when the same researcher is already editing in another tab of the browser. A stage is one step of an interview.',
  },
  protocolOwnOtherTab: {
    id: 'protocolBuilder.shell.protocolOwnOtherTab',
    defaultMessage:
      'You are editing this protocol in another tab, so you can read this stage here but not change it.',
    description:
      'Shown at the top of a stage editor when the same researcher is editing the protocol in another tab of the browser, which may show another stage. A stage is one step of an interview.',
  },
  leaseLost: {
    id: 'protocolBuilder.shell.leaseLost',
    defaultMessage:
      'You are no longer editing this protocol, so you can read this stage but not change it.',
    description:
      'Shown at the top of a stage editor when the researcher was editing the protocol but another person or another tab has since been allowed to edit it. A stage is one step of an interview.',
  },
  leaseLostTo: {
    id: 'protocolBuilder.shell.leaseLostTo',
    defaultMessage:
      '{holder} is now editing this protocol, so you can read this stage but not change it.',
    description:
      'Shown at the top of a stage editor when the researcher was editing the protocol but another person has since taken over. holder is that person’s display name. A stage is one step of an interview.',
  },
  publishedVersion: {
    id: 'protocolBuilder.shell.publishedVersion',
    defaultMessage:
      'This is published version {versionNumber, number} of the protocol, so you can read this stage but not change it.',
    description:
      'Shown at the top of a stage editor when it shows a version of the protocol that was already published for interviews. versionNumber is the number of that version. A stage is one step of an interview.',
  },
  olderSchema: {
    id: 'protocolBuilder.shell.olderSchema',
    defaultMessage:
      'This protocol uses version {schemaVersion, number} of the protocol format, which is too old to edit here, so you can read this stage but not change it.',
    description:
      'Shown at the top of a stage editor when the protocol was made for an earlier version of the Network Canvas protocol format. schemaVersion is the number of that format version. A stage is one step of an interview.',
  },
  unavailable: {
    id: 'protocolBuilder.shell.editingUnavailable',
    defaultMessage:
      'This protocol cannot be edited at the moment, so you can read this stage but not change it.',
    description:
      'Shown at the top of a stage editor when the application cannot let the researcher edit the protocol for now, and no person is the cause. A stage is one step of an interview.',
  },
});

/**
 * Why a stage is open to be read but not changed, as a sentence.
 * `isProtocolReadOnly` is that of the stage edit.
 */
export function stageReadOnlyNotice(
  intl: ReturnType<typeof useAppIntl>,
  holder: Presence | undefined,
  reason: ReadOnlyReason | undefined,
  isProtocolReadOnly: boolean,
): string {
  if (reason === undefined) {
    return holder === undefined
      ? intl.formatMessage(messages.heldByNobodyNamed)
      : intl.formatMessage(messages.heldBy, {
          holder: Redacted.value(holder.displayName),
        });
  }
  switch (reason.kind) {
    case 'person':
      return intl.formatMessage(messages.protocolHeldBy, {
        holder: Redacted.value(reason.displayName),
      });
    case 'ownOtherTab':
      return intl.formatMessage(
        isProtocolReadOnly
          ? messages.protocolOwnOtherTab
          : messages.ownOtherTab,
      );
    case 'leaseLost':
      return reason.displayName === undefined
        ? intl.formatMessage(messages.leaseLost)
        : intl.formatMessage(messages.leaseLostTo, {
            holder: Redacted.value(reason.displayName),
          });
    case 'publishedVersion':
      return intl.formatMessage(messages.publishedVersion, {
        versionNumber: reason.versionNumber,
      });
    case 'olderSchema':
      return intl.formatMessage(messages.olderSchema, {
        schemaVersion: reason.schemaVersion,
      });
    case 'unavailable':
      break;
  }
  return intl.formatMessage(messages.unavailable);
}
