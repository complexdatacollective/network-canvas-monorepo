import { useRef } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { routeFocusTargetProps } from '@codaco/fresco-ui/navigation/RouteFocus';
import { EnclosingHeadingLevel } from '@codaco/fresco-ui/typography/EnclosingHeadingLevel';
import Heading from '@codaco/fresco-ui/typography/Heading';
import Paragraph from '@codaco/fresco-ui/typography/Paragraph';

import LanguageList from './LanguageList.tsx';
import TranslationTableDialog from './table/TranslationTableDialog.tsx';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.languages.languagesPage.title',
    defaultMessage: 'Languages',
    description: 'Title of the page that manages the languages of a protocol.',
  },
  description: {
    id: 'protocolBuilder.languages.languagesPage.description',
    defaultMessage:
      'Choose the languages participants can take the interview in, and see what still needs translating.',
    description: 'Description of the page that manages protocol languages.',
  },
});

/** The protocol's languages, with the translation table that opens over them. */
const LanguagesPage = () => {
  const intl = useAppIntl();
  const headingRef = useRef<HTMLHeadingElement>(null);

  return (
    <div className="phone-landscape:px-7 tablet-landscape:px-29 px-5">
      <div className="mx-auto flex w-full max-w-4xl flex-col">
        <Heading
          level="h1"
          margin="none"
          ref={headingRef}
          {...routeFocusTargetProps}
        >
          {intl.formatMessage(messages.title)}
        </Heading>
        <Paragraph intent="lead" emphasis="muted" margin="none">
          {intl.formatMessage(messages.description)}
        </Paragraph>
      </div>
      <div className="mx-auto my-10 w-full max-w-4xl">
        <EnclosingHeadingLevel level="h1">
          <LanguageList />
        </EnclosingHeadingLevel>
      </div>
      <TranslationTableDialog fallbackFocus={() => headingRef.current} />
    </div>
  );
};

export default LanguagesPage;
