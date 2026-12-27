'use client';

import type { ComponentProps } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { CURRENT_SCHEMA_VERSION } from '@codaco/protocol-validation';

import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolMain from '../_shell/ProtocolMain';
import StageNotice from '../_stage/StageNotice';

const messages = defineMessages({
  title: {
    id: 'fresco.OlderSchemaNotice.title',
    defaultMessage: 'This page cannot be shown',
    description:
      'Title of the page shown when a person opens a page, such as the codebook, of a version that is stored in an older protocol format.',
  },
  description: {
    id: 'fresco.OlderSchemaNotice.description',
    defaultMessage:
      'This version uses schema {schema, number}. This page is only shown for schema {current, number}.',
    description:
      'Body of the page shown when a person opens a page, such as the codebook, of a version that is stored in an older protocol format. schema and current are the numbers of the two formats.',
  },
});

/** In place of a page about a version that is stored in an older schema. */
export default function OlderSchemaNotice({
  showsStagesLink,
}: Pick<ComponentProps<typeof StageNotice>, 'showsStagesLink'>) {
  const intl = useAppIntl();
  const { version } = useProtocol();
  return (
    <ProtocolMain>
      <StageNotice
        title={intl.formatMessage(messages.title)}
        description={intl.formatMessage(messages.description, {
          schema: version?.schemaVersion ?? 0,
          current: CURRENT_SCHEMA_VERSION,
        })}
        showsStagesLink={showsStagesLink}
      />
    </ProtocolMain>
  );
}
