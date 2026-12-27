import { defineMessages } from '@codaco/app-i18n/messages';

/**
 * What the section with the stage's heading says.
 *
 * The stage is where a participant picks which of the protocol's languages the
 * rest of their interview is shown in. The languages belong to the whole
 * protocol, and `StageLanguagesSection` has its own messages about them.
 */
export const languageChooserMessages = defineMessages({
  headingLabel: {
    id: 'protocolBuilder.languageChooser.headingLabel',
    defaultMessage: 'Heading',
    description:
      'Label of the field holding the heading a participant reads above the languages they choose between.',
  },
  headingHint: {
    id: 'protocolBuilder.languageChooser.headingHint',
    defaultMessage:
      'Shown above the list of languages. When a participant chooses a language, the heading is shown in that language.',
    description:
      'Guidance under the field holding the heading of the language-choosing stage. The heading is shown in the language the participant has chosen, so it changes to that language’s translation as soon as they choose.',
  },
});
