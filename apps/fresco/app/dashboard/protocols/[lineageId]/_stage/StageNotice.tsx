'use client';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';
import Link from '~/components/Link';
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
  showsStagesLink = true,
}: Readonly<{
  title: string;
  description: string;
  /** Not on the page with all stages, to which the link leads. */
  showsStagesLink?: boolean;
}>) {
  const intl = useAppIntl();
  const { summary, source } = useProtocol();
  return (
    <div className="max-w-2xl">
      <Heading level="h1" {...routeFocusTargetProps}>
        {title}
      </Heading>
      <Paragraph>{description}</Paragraph>
      {showsStagesLink && (
        <Link
          href={protocolPath(summary.lineageId, source, { page: 'stages' })}
          className="[--link-underline-rest:100%_1px]"
        >
          {intl.formatMessage(messages.back)}
        </Link>
      )}
    </div>
  );
}
