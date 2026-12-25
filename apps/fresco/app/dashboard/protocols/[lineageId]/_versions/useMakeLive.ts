'use client';

import { useRouter } from 'next/navigation';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import useDialog from '@codaco/fresco-ui/dialogs/useDialog';
import type { VersionSummary } from '~/lib/protocol-editing/viewModels';

import { useProtocol } from '../_shell/ProtocolContext';
import { sentenceOf, succeed } from './confirmOutcome';

const messages = defineMessages({
  title: {
    id: 'fresco.useMakeLive.title',
    defaultMessage: 'Use version {version, number} for new interviews?',
    description:
      'Title of the question before an earlier version of a protocol becomes the live version, which new interviews use.',
  },
  description: {
    id: 'fresco.useMakeLive.description',
    defaultMessage:
      '{live, select, none {New interviews will use version {version, number}.} other {New interviews will use version {version, number} in place of version {live}.}} Existing interviews do not change: each one stays on the version that it started with. The draft and the links for participants also stay as they are.',
    description:
      'Explains what happens when an earlier version of a protocol becomes the live version. live is the number of the version that new interviews use now, or “none”.',
  },
  confirm: {
    id: 'fresco.useMakeLive.confirm',
    defaultMessage: 'Use version {version, number}',
    description:
      'Button that makes an earlier version of a protocol the live version.',
  },
  cancel: {
    id: 'fresco.useMakeLive.cancel',
    defaultMessage: 'Cancel',
    description: 'Button that leaves the live version of a protocol as it is.',
  },
});

/** Asks, and then uses an earlier version for new interviews. */
export function useMakeLive() {
  const intl = useAppIntl();
  const { confirm } = useDialog();
  const router = useRouter();
  const { client, summary } = useProtocol();

  return async (
    { rowId, versionNumber: version }: VersionSummary,
    finalFocus: () => HTMLElement | null,
  ) => {
    await confirm({
      intent: 'default',
      title: intl.formatMessage(messages.title, { version }),
      description: intl.formatMessage(messages.description, {
        version,
        live: summary.live?.versionNumber ?? 'none',
      }),
      confirmLabel: intl.formatMessage(messages.confirm, { version }),
      cancelLabel: intl.formatMessage(messages.cancel),
      finalFocus,
      describeError: sentenceOf,
      onConfirm: async () => {
        succeed(await client.versions.makeLive(rowId));
        router.refresh();
      },
    });
  };
}
