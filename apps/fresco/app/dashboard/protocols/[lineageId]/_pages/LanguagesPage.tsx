'use client';

import { useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import PageHeader from '@codaco/fresco-ui/typography/PageHeader';
import LanguageList from '@codaco/protocol-builder/languages/LanguageList';
import TranslationTableDialog from '@codaco/protocol-builder/languages/table/TranslationTableDialog';

import { useProtocol } from '../_shell/ProtocolContext';
import ProtocolMain from '../_shell/ProtocolMain';
import OlderSchemaNotice from './OlderSchemaNotice';
import { usePageLeaveCheck } from './usePageLeaveCheck';

const messages = defineMessages({
  title: {
    id: 'fresco.LanguagesPage.title',
    defaultMessage: 'Languages',
    description:
      'Title of the page with the languages of a protocol and their translations.',
  },
  description: {
    id: 'fresco.LanguagesPage.description',
    defaultMessage:
      'The languages that participants can choose, and the translations that are missing.',
    description: 'Introduction below the title of the Languages page.',
  },
});

export default function LanguagesPage() {
  const intl = useAppIntl();
  const { protocol } = useProtocol();
  const header = useRef<HTMLDivElement>(null);
  usePageLeaveCheck();

  if (protocol === null) return <OlderSchemaNotice />;
  return (
    <ProtocolMain>
      <div ref={header}>
        <PageHeader
          className="max-w-3xl"
          headerText={intl.formatMessage(messages.title)}
          subHeaderText={intl.formatMessage(messages.description)}
        />
      </div>
      <div className="mt-10 max-w-5xl">
        <EnclosingHeadingLevel level="h1">
          <LanguageList />
        </EnclosingHeadingLevel>
      </div>
      <TranslationTableDialog
        fallbackFocus={() => header.current?.querySelector('h1') ?? null}
      />
    </ProtocolMain>
  );
}
