import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import Section from '@codaco/fresco-ui/Section';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import { useEditorProtocol } from '../host/EditorHostProvider.tsx';
import { ProtocolLanguages } from './ProtocolLanguages.tsx';
import TranslationFallback from './TranslationFallback.tsx';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.languages.languageList.title',
    defaultMessage: 'Protocol languages',
    description: 'Heading of the list of languages a protocol is written in.',
  },
  description: {
    id: 'protocolBuilder.languages.languageList.description',
    defaultMessage:
      'Participants can take the interview in any of these languages. Where something is not translated, they see the first of the following languages that has a translation:',
    description:
      'Introduction to the list of protocol languages, shown when the protocol has more than one. Its second sentence introduces a numbered list, under it, of the languages a participant may see, in the order they are tried where something is not translated. The list of protocol languages is in alphabetical order; its order has no effect on which language participants see.',
  },
  descriptionSingle: {
    id: 'protocolBuilder.languages.languageList.descriptionSingle',
    defaultMessage:
      'Participants take the interview in this language. Add more languages to let them choose one.',
    description:
      'Explanation of the list of protocol languages, shown when the protocol has only one language.',
  },
});

/** The Languages page's list of the protocol's languages. */
const LanguageList = () => {
  const intl = useAppIntl();
  const multilingual = useEditorProtocol(
    ({ localization }) => localization.locales.length > 1,
  );

  return (
    <Section
      title={intl.formatMessage(messages.title)}
      description={
        multilingual ? (
          <>
            <Paragraph>{intl.formatMessage(messages.description)}</Paragraph>
            <TranslationFallback />
          </>
        ) : (
          intl.formatMessage(messages.descriptionSingle)
        )
      }
    >
      <ProtocolLanguages />
    </Section>
  );
};

export default LanguageList;
