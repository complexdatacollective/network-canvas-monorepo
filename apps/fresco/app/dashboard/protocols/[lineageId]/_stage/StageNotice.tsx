'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import GuardedLink from '~/components/navigation/GuardedLink';
import { protocolPath } from '~/lib/protocol-editing/paths';

import { useProtocol } from '../_shell/ProtocolContext';

const messages = defineMessages({
  back: {
    id: 'fresco.StageNotice.back',
    defaultMessage: 'Show all stages',
    description:
      'Link on the page shown instead of a stage that cannot be opened. It leads to the page with all stages of the protocol.',
  },
});

/** In place of a stage that cannot be opened. */
export default function StageNotice({
  title,
  description,
}: Readonly<{ title: string; description: string }>) {
  const intl = useAppIntl();
  const { summary, source } = useProtocol();
  return (
    <div className="max-w-2xl">
      <Heading level="h1" {...routeFocusTargetProps}>
        {title}
      </Heading>
      <Paragraph>{description}</Paragraph>
      <GuardedLink
        href={protocolPath(summary.lineageId, source, { page: 'stages' })}
        className="focusable text-link rounded-xs font-bold underline underline-offset-2"
      >
        {intl.formatMessage(messages.back)}
      </GuardedLink>
    </div>
  );
}
