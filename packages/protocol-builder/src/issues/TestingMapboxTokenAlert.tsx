import { useSyncExternalStore } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';

import { useEditorHost } from '../host/EditorHostProvider.tsx';

const messages = defineMessages({
  revokedMapboxTestingToken: {
    id: 'protocolBuilder.testingMapboxTokenAlert.revokedMapboxTestingToken',
    defaultMessage: 'Revoked Mapbox testing token',
    description:
      "Title of an error alert in the Issues panel of the toolbar, shown when the protocol uses Network Canvas's retired Mapbox testing token. Mapbox is the map service used by Geospatial stages.",
  },
  thisProtocolUsesARetiredNetwork: {
    id: 'protocolBuilder.testingMapboxTokenAlert.thisProtocolUsesARetiredNetwork',
    defaultMessage:
      'This protocol uses a retired Network Canvas Mapbox testing token. It was revoked on 2 September 2026, so maps in Geospatial stages will not load. Replace it with your own token in the Resource Library.',
    description:
      'Body of the error alert about the revoked Mapbox testing token. Says maps in Geospatial stages will not load and tells the researcher to replace the token with their own in the Resource Library.',
  },
  howToGetAMapboxToken: {
    id: 'protocolBuilder.testingMapboxTokenAlert.howToGetAMapboxToken',
    defaultMessage: 'How to get a Mapbox token',
    description:
      "Button in the Mapbox token alerts. Opens Mapbox's help page, in a new browser tab, on how to create an access token.",
  },
  usingATestingMapboxToken: {
    id: 'protocolBuilder.testingMapboxTokenAlert.usingATestingMapboxToken',
    defaultMessage: 'Using a testing Mapbox token',
    description:
      "Title of a warning alert in the Issues panel of the toolbar, shown when the protocol uses Network Canvas's shared Mapbox testing token.",
  },
  thisProtocolUsesNetworkCanvasSShared: {
    id: 'protocolBuilder.testingMapboxTokenAlert.thisProtocolUsesNetworkCanvasSShared',
    defaultMessage:
      "This protocol uses Network Canvas's shared Mapbox testing token so the map renders out of the box. It is rate-limited and for evaluation only. Before you deploy this study, replace it with your own token in the Resource Library.",
    description:
      'Body of the warning alert about the shared Mapbox testing token. Says it is rate-limited and for evaluation only, and tells the researcher to replace it with their own token in the Resource Library before deploying the study.',
  },
});

const MAPBOX_TOKEN_HELP_URL =
  'https://docs.mapbox.com/help/getting-started/access-tokens/';

const openMapboxTokenHelp = () => {
  window.open(MAPBOX_TOKEN_HELP_URL, '_blank', 'noopener,noreferrer');
};

/**
 * Which of Network Canvas's own tokens the protocol has: the retired one
 * before the current one. The host answers from the origin of each key,
 * because it may withhold the keys themselves.
 */
export const useTestingTokenOrigin = () => {
  const { apiKeyOrigins } = useEditorHost().resources;
  const origins = new Set(
    useSyncExternalStore(
      apiKeyOrigins.subscribe,
      apiKeyOrigins.getSnapshot,
      apiKeyOrigins.getSnapshot,
    ).values(),
  );
  if (origins.has('retired')) return 'retired';
  return origins.has('testing') ? 'testing' : null;
};

export const useTestingMapboxTokenAlertShown = () =>
  useTestingTokenOrigin() !== null;

/**
 * Notice in the Issues panel about Network Canvas's shared Mapbox testing token, which is
 * embedded in geospatial templates so the map works out of the box.
 *
 * - Current token: a warning, reminding the researcher to swap in their own
 *   token before fielding the study.
 * - Retired token, revoked in the Mapbox console: an error, because every
 *   Geospatial map in the protocol now fails to load. A protocol carrying both
 *   shows only this one — the broken map is the thing to fix, and replacing
 *   the token clears the reminder as well.
 *
 * Renders nothing for protocols that carry neither.
 */
const TestingMapboxTokenAlert = () => {
  const intl = useAppIntl();
  const origin = useTestingTokenOrigin();

  if (origin === null) return null;

  if (origin === 'retired') {
    return (
      <Alert variant="destructive">
        <AlertTitle>
          {intl.formatMessage(messages.revokedMapboxTestingToken)}
        </AlertTitle>
        <AlertDescription className="space-y-4 text-sm">
          <span className="block">
            {intl.formatMessage(messages.thisProtocolUsesARetiredNetwork)}
          </span>
          <Button onClick={openMapboxTokenHelp}>
            {intl.formatMessage(messages.howToGetAMapboxToken)}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="warning">
      <AlertTitle>
        {intl.formatMessage(messages.usingATestingMapboxToken)}
      </AlertTitle>
      <AlertDescription className="space-y-4 text-sm">
        <span className="block">
          {intl.formatMessage(messages.thisProtocolUsesNetworkCanvasSShared)}
        </span>
        <Button onClick={openMapboxTokenHelp}>
          {intl.formatMessage(messages.howToGetAMapboxToken)}
        </Button>
      </AlertDescription>
    </Alert>
  );
};

export default TestingMapboxTokenAlert;
