import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import {
  defaultLanguageTextProblemOf,
  fallbackLanguageMissingOf,
} from '@codaco/protocol-builder-core/derived/issues';
import { isBuiltInWordingSummary } from '@codaco/protocol-builder-core/download/defaultLanguageText';
import { isFallbackLanguageMissing } from '@codaco/protocol-builder-core/download/downloadRefusal';

import { useEditorProtocol } from '../host/EditorHostProvider.tsx';
import PlaceLink from '../host/PlaceLink.tsx';
import {
  DownloadRefusalMessage,
  DownloadRefusalTitle,
} from './describeProtocolProblems.ts';
import type { IssueNoteProps } from './issueNote.ts';

const messages = defineMessages({
  chooseFallbackLanguage: {
    id: 'protocolBuilder.fallbackLanguage.choose',
    defaultMessage: 'Choose a fallback language',
    description:
      'Link in the notice about a protocol that needs a fallback language and has none. It opens the Languages page, where the fallback language is chosen.',
  },
  showMissingWording: {
    id: 'protocolBuilder.builtInWording.showMissing',
    defaultMessage: 'Show the wording to translate',
    description:
      'Link in the notice about built-in wording missing in the protocol’s default language. It opens the translation table showing only the text that has no translation in that language.',
  },
  editFinishStage: {
    id: 'protocolBuilder.finishStageText.editFinishStage',
    defaultMessage: 'Edit the stage that ends the interview',
    description:
      'Link in the notice about the missing closing or finished screen text. It opens the editor for the stage that ends the interview.',
  },
});

const useDownloadRefusalProblem = () => {
  const textProblem = useEditorProtocol(defaultLanguageTextProblemOf);
  const fallbackProblem = useEditorProtocol(fallbackLanguageMissingOf);
  return textProblem ?? fallbackProblem;
};

export const useDefaultLanguageTextAlertShown = () =>
  useDownloadRefusalProblem() !== null;

/**
 * Note in the Issues panel shown whenever text a participant must read has none in
 * the protocol's default language: a stage that ends the interview with no
 * text for a screen it shows, or Network Canvas's built-in wording, in a new
 * protocol in a language Network Canvas has no wording in, or text a
 * researcher cleared. Once that text is written, it is shown while such a
 * protocol has no fallback language. The protocol can still be edited and
 * saved; only downloading it is refused. Not dismissable, because the
 * download stays refused until the text is written and the language chosen.
 * Renders nothing otherwise.
 */
const DefaultLanguageTextAlert = ({ onNavigate }: IssueNoteProps) => {
  const intl = useAppIntl();
  const problem = useDownloadRefusalProblem();

  if (problem === null) return null;

  return (
    <Alert variant="warning">
      <AlertTitle>
        <DownloadRefusalTitle />
      </AlertTitle>
      <AlertDescription className="space-y-4 text-sm">
        <span className="block">
          <DownloadRefusalMessage problem={problem} />
        </span>
        {isFallbackLanguageMissing(problem) ? (
          <PlaceLink place={{ page: 'languages' }} onNavigate={onNavigate}>
            {intl.formatMessage(messages.chooseFallbackLanguage)}
          </PlaceLink>
        ) : isBuiltInWordingSummary(problem) ? (
          <PlaceLink
            place={{
              page: 'translations',
              missing: { kind: 'language', locale: problem.locale },
            }}
            onNavigate={onNavigate}
          >
            {intl.formatMessage(messages.showMissingWording)}
          </PlaceLink>
        ) : (
          <PlaceLink
            place={{ page: 'stage', stageId: problem.stageId }}
            onNavigate={onNavigate}
          >
            {intl.formatMessage(messages.editFinishStage)}
          </PlaceLink>
        )}
      </AlertDescription>
    </Alert>
  );
};

export default DefaultLanguageTextAlert;
