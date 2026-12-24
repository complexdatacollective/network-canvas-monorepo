import { useSelector } from 'react-redux';
import { Link } from 'wouter';

import { defineMessages } from '@codaco/app-i18n/messages';
import { useAppIntl } from '@codaco/app-i18n/react';
import { Alert, AlertDescription, AlertTitle } from '@codaco/fresco-ui/Alert';
import { Button } from '@codaco/fresco-ui/Button';
import { resourceUseMessages } from '@codaco/protocol-builder/display/assetMetadataMessages';
import { getHasUnusedAssets, getUnusedAssets } from '~/selectors/issues';

const messages = defineMessages({
  issueDescription: {
    id: 'architect.assetBrowser.unusedAssetsAlert.issueDescription',
    defaultMessage:
      '{count, plural, one {This resource is not used by any stage in your protocol. Use it in a stage, or remove it from the Resource Library.} other {These resources are not used by any stage in your protocol. Use them in a stage, or remove them from the Resource Library.}}',
    description:
      'Text of the warning in the Issues panel of the toolbar about resources that no stage uses. count is the number of unused resources. A button that opens the Resource Library follows.',
  },
  openResourceLibrary: {
    id: 'architect.assetBrowser.unusedAssetsAlert.openResourceLibrary',
    defaultMessage: 'Go to the Resource Library',
    description:
      'Button in the warning about unused resources in the Issues panel of the toolbar. It opens the Resource Library page, where the resources can be removed.',
  },
});

export const useUnusedAssetsIssueShown = () => useSelector(getHasUnusedAssets);

/**
 * The warning about unused resources in the Issues panel, which can be read
 * from any page: it says how many there are and links to the Resource
 * Library, where they can be removed. Renders nothing when every resource is in use.
 */
export const UnusedAssetsIssue = () => {
  const intl = useAppIntl();
  const { count } = useSelector(getUnusedAssets);

  if (count === 0) {
    return null;
  }

  return (
    <Alert variant="warning">
      <AlertTitle>
        {intl.formatMessage(resourceUseMessages.unused, { count })}
      </AlertTitle>
      <AlertDescription className="space-y-4 text-sm">
        <span className="block">
          {intl.formatMessage(messages.issueDescription, { count })}
        </span>
        <Button asChild>
          <Link href="/protocol/assets">
            {intl.formatMessage(messages.openResourceLibrary)}
          </Link>
        </Button>
      </AlertDescription>
    </Alert>
  );
};
