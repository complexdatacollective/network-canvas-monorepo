'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import type { SourceId } from '~/lib/protocol-editing/viewModels';

import { useProtocol } from './ProtocolContext';

export const sourceMessages = defineMessages({
  draft: {
    id: 'fresco.sourceName.draft',
    defaultMessage: 'Draft of version {version, number}',
    description:
      'Name of the draft of a protocol. version is the number that it gets when it is published. Draft is a noun.',
  },
  version: {
    id: 'fresco.sourceName.version',
    defaultMessage: 'Version {version, number}',
    description: 'Name of a published version of a protocol.',
  },
});

/** Names the draft after the version that it becomes when it is published. */
export function useSourceName(): (source: SourceId) => string {
  const intl = useAppIntl();
  const { versions } = useProtocol().summary;
  const next =
    Math.max(0, ...versions.map(({ versionNumber }) => versionNumber)) + 1;
  return (source) =>
    source === 'draft'
      ? intl.formatMessage(sourceMessages.draft, { version: next })
      : intl.formatMessage(sourceMessages.version, {
          version: Number(source.slice(1)),
        });
}
