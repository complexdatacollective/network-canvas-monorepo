import { useEffect, useRef, useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { focusRouteTarget } from '@codaco/fresco-ui/navigation/RouteFocus';
import { localizationCoverageOf } from '@codaco/protocol-builder-core/derived/translationRows';
import { sortByLanguageName } from '@codaco/protocol-validation';

import { useLanguageName } from '../display/useLanguageName.ts';
import {
  useEditorHost,
  useEditorProtocol,
} from '../host/EditorHostProvider.tsx';
import PlaceLink from '../host/PlaceLink.tsx';
import type { IssueNoteProps } from './issueNote.ts';

const messages = defineMessages({
  missingTitle: {
    id: 'protocolBuilder.localization.localizationAlert.missingTitle',
    defaultMessage: 'Not everything is translated yet',
    description:
      'Title of the informational note in the Issues panel of the toolbar, shown while some of the protocol’s wording has no translation in one or more of its languages.',
  },
  missingDescription: {
    id: 'protocolBuilder.localization.localizationAlert.missingDescription',
    defaultMessage:
      'Some wording isn’t translated into {languages} yet. Participants see it in another language instead.',
    description:
      'Notice shown while some of the protocol’s wording has no translation in one or more of its languages. languages is the list of those languages, already joined in the reader’s language, for example “French, German and Tibetan”.',
  },
  showMissing: {
    id: 'protocolBuilder.localization.localizationAlert.showMissing',
    defaultMessage: 'Show missing translations',
    description:
      'Link in the note about missing translations in the Issues panel of the toolbar. It opens the translation table showing only the localized strings with a translation missing.',
  },
  dismissMissing: {
    id: 'protocolBuilder.localization.localizationAlert.dismissMissing',
    defaultMessage: 'Dismiss the note about missing translations',
    description:
      'Accessible name of the button that hides the note about missing translations in the Issues panel of the toolbar. The note comes back if more translations go missing.',
  },
});

/**
 * Whether the note about missing translations shows, and what it is about.
 *
 * Also follows the count down, so gaps that appear after a partial fix are
 * measured against what is missing now rather than what was missing when the
 * note was dismissed. That runs wherever this is used, including while the
 * note is not drawn.
 */
const useMissingTranslationsNote = () => {
  const { preferences } = useEditorHost();
  const { warnings } = useEditorProtocol(localizationCoverageOf);
  const { dismissedMissingTranslations } = preferences;
  const dismissedAt = useSyncExternalStore(
    dismissedMissingTranslations.subscribe,
    dismissedMissingTranslations.getSnapshot,
    dismissedMissingTranslations.getSnapshot,
  );

  const missingCount = warnings.length;
  const isDismissed = dismissedAt !== null && missingCount <= dismissedAt;
  const showsMissing = missingCount > 0 && !isDismissed;

  useEffect(() => {
    if (dismissedAt === null || missingCount >= dismissedAt) return;
    preferences.dismissMissingTranslations(missingCount);
  }, [preferences, dismissedAt, missingCount]);

  const dismiss = () => preferences.dismissMissingTranslations(missingCount);
  return { showsMissing, warnings, dismiss };
};

export const useLocalizationAlertShown = () =>
  useMissingTranslationsNote().showsMissing;

/**
 * Note in the Issues panel naming the languages some of the protocol's text is not
 * translated into. It does not stop the protocol being saved or used.
 *
 * It can be dismissed, because a protocol may be translated in part on
 * purpose. The dismissal is remembered with the number of translations missing
 * at that moment, so the note returns once there are more.
 */
const LocalizationAlert = ({ onNavigate }: IssueNoteProps) => {
  const intl = useAppIntl();
  const languageName = useLanguageName();
  const { showsMissing, warnings, dismiss } = useMissingTranslationsNote();
  const focusOnRemoval = useRef(false);

  // Dismissing removes the button that holds focus, which would drop it to
  // the document body. Wait until the button is gone, then hand focus to the
  // page heading, the same landing point a route change uses.
  useEffect(() => {
    if (showsMissing || !focusOnRemoval.current) return;
    focusOnRemoval.current = false;
    focusRouteTarget();
  }, [showsMissing]);

  if (!showsMissing) return null;

  const languagesWithGaps = sortByLanguageName(
    [...new Set(warnings.map((warning) => warning.locale))],
    languageName,
    intl.locale,
  );

  const handleDismiss = () => {
    focusOnRemoval.current = true;
    dismiss();
  };

  return (
    <Alert
      variant="info"
      dismissible
      dismissLabel={intl.formatMessage(messages.dismissMissing)}
      onDismissed={handleDismiss}
    >
      <AlertTitle>{intl.formatMessage(messages.missingTitle)}</AlertTitle>
      <AlertDescription className="space-y-4 text-sm">
        <span className="block">
          {intl.formatMessage(messages.missingDescription, {
            languages: intl.formatList(languagesWithGaps.map(languageName), {
              type: 'conjunction',
            }),
          })}
        </span>
        <PlaceLink
          place={{ page: 'translations', missing: { kind: 'any' } }}
          onNavigate={onNavigate}
        >
          {intl.formatMessage(messages.showMissing)}
        </PlaceLink>
      </AlertDescription>
    </Alert>
  );
};

export default LocalizationAlert;
