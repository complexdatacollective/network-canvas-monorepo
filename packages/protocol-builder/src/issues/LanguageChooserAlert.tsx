import { useEffect, useRef, useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { focusRouteTarget } from '@codaco/fresco-ui/navigation/RouteFocus';
import { lacksLanguageChooser } from '@codaco/protocol-builder-core/derived/issues';

import {
  useEditorHost,
  useEditorProtocol,
} from '../host/EditorHostProvider.tsx';

const messages = defineMessages({
  title: {
    id: 'protocolBuilder.localization.languageChooserAlert.title',
    defaultMessage: 'Participants can’t choose a language',
    description:
      'Title of the note in the Issues panel of the toolbar, shown while the protocol has more than one language but no Language Chooser stage.',
  },
  description: {
    id: 'protocolBuilder.localization.languageChooserAlert.description',
    defaultMessage:
      'This protocol has more than one language but no Language Chooser stage. Each interview opens in the language that best matches the participant’s browser settings. Add a Language Chooser stage if participants should choose the language themselves.',
    description:
      'Note shown while the protocol has more than one language but no Language Chooser stage. "Language Chooser" is the name of a stage type in the list of stages a researcher can add, so translate it the same way as that name.',
  },
  dismiss: {
    id: 'protocolBuilder.localization.languageChooserAlert.dismiss',
    defaultMessage:
      'Dismiss the note that participants can’t choose a language',
    description:
      'Accessible name of the button that hides the note saying participants can’t choose a language. The note stays hidden for this protocol.',
  },
});

export const useLanguageChooserAlertShown = () => {
  const { languageChooserNoteDismissed: dismissed } =
    useEditorHost().preferences;
  const isDismissed = useSyncExternalStore(
    dismissed.subscribe,
    dismissed.getSnapshot,
    dismissed.getSnapshot,
  );
  return useEditorProtocol(lacksLanguageChooser) && !isDismissed;
};

/**
 * Note in the Issues panel, shown while the protocol has several languages but no
 * Language Chooser stage. Leaving the stage out is valid, since each interview
 * then opens in the language that best matches the participant's browser, so
 * the note can be dismissed for good.
 */
const LanguageChooserAlert = () => {
  const intl = useAppIntl();
  const { preferences } = useEditorHost();
  const isShown = useLanguageChooserAlertShown();
  const focusOnRemoval = useRef(false);

  // Dismissing removes the button that holds focus. Once it is gone, hand
  // focus to the page heading, as the missing-translations note does.
  useEffect(() => {
    if (isShown || !focusOnRemoval.current) return;
    focusOnRemoval.current = false;
    focusRouteTarget();
  }, [isShown]);

  if (!isShown) return null;

  const handleDismiss = () => {
    focusOnRemoval.current = true;
    preferences.dismissLanguageChooserNote();
  };

  return (
    <Alert
      variant="info"
      dismissible
      dismissLabel={intl.formatMessage(messages.dismiss)}
      onDismissed={handleDismiss}
    >
      <AlertTitle>{intl.formatMessage(messages.title)}</AlertTitle>
      <AlertDescription className="text-sm">
        {intl.formatMessage(messages.description)}
      </AlertDescription>
    </Alert>
  );
};

export default LanguageChooserAlert;
