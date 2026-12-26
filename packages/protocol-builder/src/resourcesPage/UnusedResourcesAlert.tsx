import type { ReactNode } from 'react';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { unusedAssetsOf } from '@codaco/protocol-builder-core/derived/issues';

import { resourceUseMessages } from '../display/assetMetadataMessages.ts';
import { useEditorProtocol } from '../host/EditorHostProvider.tsx';

// Rich-text tag renderers live at module scope so they keep one identity across
// renders (an inline arrow returning JSX is a component defined during render).
const renderStrong = (chunks: ReactNode[]) => <strong>{chunks}</strong>;

const messages = defineMessages({
  notUsedByAnyStage: {
    id: 'protocolBuilder.assetBrowser.unusedAssetsAlert.notUsedByAnyStage',
    defaultMessage:
      '{count, plural, one {This resource is not used by any stage in your protocol and is marked <strong>Unused</strong> below. Reference it in a stage, or remove it to keep your protocol tidy.} other {These resources are not used by any stage in your protocol and are marked <strong>Unused</strong> below. Reference them in a stage, or remove them to keep your protocol tidy.}}',
    description:
      'Body of the warning at the top of the resource library about resources that no stage uses. count is the number of unused resources; strong marks the word Unused, which matches the Unused badge shown on each such resource card.',
  },
});

/**
 * Warns on the Resources page that the protocol contains resources that no
 * stage uses. Renders nothing when every resource is in use.
 */
export default function UnusedResourcesAlert() {
  const intl = useAppIntl();
  const { count } = useEditorProtocol(unusedAssetsOf);
  if (count === 0) return null;
  return (
    <Alert variant="warning">
      <AlertTitle headingLevel="h2">
        {intl.formatMessage(resourceUseMessages.unused, { count })}
      </AlertTitle>
      <AlertDescription>
        {intl.formatMessage(messages.notUsedByAnyStage, {
          count,
          strong: renderStrong,
        })}
      </AlertDescription>
    </Alert>
  );
}
